import { FieldReport, VerificationRecord, Agent, Incident } from '../models/index.js';
import { scopeFilter, assertInScope } from '../middleware/scope.js';
import { resolveEvent, isOid, singlePuStatus } from '../services/stats.js';
import { audit } from '../services/audit.js';
import { notifyUsers } from '../services/notify.js';
import { broadcastOps } from '../sockets/index.js';
import { getSettingsMap } from './metaController.js';
import { PENDING_REPORT_STATUSES, REPORT_STATUS_LABELS } from '../config/constants.js';
import { badRequest, conflict, notFound, paginate, pageResult } from '../utils/http.js';

const POPULATE = [
  { path: 'pollingUnit', select: 'name code address' },
  { path: 'ward', select: 'name code' },
  { path: 'lga', select: 'name code' },
  { path: 'observer', select: 'fullName agentRef pollingUnit' },
  { path: 'verification.reviewer', select: 'name role' },
];

export async function queue(req, res) {
  const event = await resolveEvent(req.query.event);
  const filter = { electionEvent: event._id, isFinal: true, ...scopeFilter(req.user) };
  const bucket = req.query.bucket || 'pending';
  if (bucket === 'pending') filter.status = { $in: PENDING_REPORT_STATUSES };
  else if (bucket === 'mine') {
    filter.status = 'under_verification';
    filter['verification.reviewer'] = req.user._id;
  } else if (['verified', 'rejected'].includes(bucket)) filter.status = bucket;
  if (req.query.lga && isOid(req.query.lga) && !filter.lga) filter.lga = req.query.lga;
  const p = paginate(req.query);
  const [items, total, counts] = await Promise.all([
    FieldReport.find(filter)
      .populate(POPULATE)
      .sort(bucket === 'pending' ? { submittedAt: 1 } : { 'verification.decidedAt': -1 })
      .skip(p.skip)
      .limit(p.limit)
      .select('-original')
      .lean(),
    FieldReport.countDocuments(filter),
    FieldReport.aggregate([
      { $match: { electionEvent: event._id, isFinal: true, ...scopeFilter(req.user) } },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]),
  ]);
  res.json({ ...pageResult(items, total, p), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])) });
}

/** Full review workspace: original submission, current values, amendments, supporting records. */
export async function workspace(req, res) {
  if (!isOid(req.params.id)) throw badRequest('Invalid report id');
  const report = await FieldReport.findById(req.params.id).populate(POPULATE).lean();
  if (!report) throw notFound('Report not found');
  assertInScope(req.user, report);
  const [records, otherReports, incidents, observer] = await Promise.all([
    VerificationRecord.find({ report: report._id }).populate('reviewer', 'name role').sort({ createdAt: 1 }).lean(),
    FieldReport.find({ pollingUnit: report.pollingUnit._id, electionEvent: report.electionEvent, isFinal: true, _id: { $ne: report._id } })
      .populate('observer', 'fullName agentRef')
      .select('reference status submittedAt accreditationStatus votingStatus materialsStatus observer')
      .lean(),
    Incident.find({ pollingUnit: report.pollingUnit._id, electionEvent: report.electionEvent })
      .select('reference title status priority category createdAt confirmation')
      .lean(),
    Agent.findById(report.observer._id).select('agentRef pollingUnit status checkIns').lean(),
  ]);
  const checkIn = observer?.checkIns?.find((c) => String(c.electionEvent) === String(report.electionEvent));
  const automatedChecks = {
    observerAssigned: String(observer?.pollingUnit) === String(report.pollingUnit._id),
    observerActive: observer?.status === 'active',
    observerCheckedIn: !!checkIn,
    checkInAt: checkIn?.at || null,
    arrivalBeforeSubmission: !report.arrivalTime || new Date(report.arrivalTime) <= new Date(report.submittedAt),
    corroboratingReports: otherReports.length,
    amendments: report.amendments?.length || 0,
  };
  res.json({ report, records, otherReports, incidents, automatedChecks });
}

async function recordAndBroadcast(req, report, action, fromStatus, notes, checks) {
  const rec = await VerificationRecord.create({
    report: report._id, reviewer: req.user._id, reviewerName: req.user.name, action, fromStatus, toStatus: report.status, notes, checks,
  });
  await audit(req, `verification.${action}`, {
    entityType: 'FieldReport', entityId: report._id, entityRef: report.reference,
    details: { fromStatus, toStatus: report.status, notes }, lga: report.lga, ward: report.ward,
  });
  const populated = await FieldReport.findById(report._id).populate(POPULATE).select('-original').lean();
  const area = { lga: report.lga, ward: report.ward };
  broadcastOps('report:updated', populated, area);
  if (fromStatus !== report.status) {
    const puStatus = await singlePuStatus({ _id: report.electionEvent }, report.pollingUnit);
    broadcastOps('pu:status', { pollingUnit: report.pollingUnit, ...puStatus }, area);
    broadcastOps('stats:changed', { reason: 'verification' }, area);
    broadcastOps(
      'activity',
      { type: `verification.${action}`, at: new Date(), text: `${report.reference} ${REPORT_STATUS_LABELS[report.status].toLowerCase()} by ${req.user.name}`, link: `/reports/${report._id}` },
      area
    );
  }
  return { record: rec, report: populated };
}

export async function startReview(req, res) {
  const report = await FieldReport.findById(req.params.id);
  if (!report) throw notFound('Report not found');
  assertInScope(req.user, report);
  if (!PENDING_REPORT_STATUSES.includes(report.status)) throw conflict(`Report is already ${REPORT_STATUS_LABELS[report.status]}`);
  if (report.status === 'under_verification' && String(report.verification?.reviewer) !== String(req.user._id)) {
    throw conflict('Another reviewer is already verifying this report');
  }
  const from = report.status;
  report.status = 'under_verification';
  report.verification = { ...(report.verification?.toObject?.() || {}), reviewer: req.user._id, startedAt: new Date() };
  await report.save();
  res.json(await recordAndBroadcast(req, report, 'start_review', from, 'Verification started'));
}

export async function addNote(req, res) {
  const report = await FieldReport.findById(req.params.id);
  if (!report) throw notFound('Report not found');
  assertInScope(req.user, report);
  res.json(await recordAndBroadcast(req, report, 'note', report.status, req.body.notes));
}

export async function decide(req, res) {
  const report = await FieldReport.findById(req.params.id);
  if (!report) throw notFound('Report not found');
  assertInScope(req.user, report);
  if (!PENDING_REPORT_STATUSES.includes(report.status)) {
    throw conflict(`Report has already been ${REPORT_STATUS_LABELS[report.status].toLowerCase()}. A new amendment is required before re-review.`);
  }
  const { decision, notes, checks = {} } = req.body;
  const settings = await getSettingsMap();
  if (decision === 'verify' && settings.requireVerificationChecklist) {
    const required = ['pollingUnitMatches', 'observerAssigned', 'timestampsConsistent'];
    const missing = required.filter((k) => checks[k] !== true);
    if (missing.length) throw badRequest(`Complete the verification checklist before approving (${missing.join(', ')})`);
  }
  const from = report.status;
  report.status = decision === 'verify' ? 'verified' : 'rejected';
  report.verification = {
    reviewer: req.user._id,
    startedAt: report.verification?.startedAt || new Date(),
    decidedAt: new Date(),
    notes,
  };
  await report.save();
  const result = await recordAndBroadcast(req, report, decision, from, notes, checks);
  await notifyUsers([report.submittedBy], {
    type: `report.${report.status}`,
    title: `Report ${report.reference} ${report.status}`,
    message: notes,
    link: `/field/reports/${report._id}`,
  });
  res.json(result);
}
