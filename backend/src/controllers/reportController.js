import { FieldReport, VerificationRecord, Agent } from '../models/index.js';
import { REPORT_CONTENT_KEYS } from '../models/FieldReport.js';
import { scopeFilter, assertInScope } from '../middleware/scope.js';
import { resolveEvent, isOid, singlePuStatus } from '../services/stats.js';
import { audit } from '../services/audit.js';
import { notifyRoles } from '../services/notify.js';
import { broadcastOps, emitToUser } from '../sockets/index.js';
import { getSettingsMap } from './metaController.js';
import { myAgent } from './agentController.js';
import { ROLES } from '../config/roles.js';
import { REPORT_STATUS_LABELS, REPORT_STATUSES } from '../config/constants.js';
import { reportReference } from '../utils/references.js';
import { badRequest, conflict, forbidden, notFound, paginate, pageResult, escapeRegex, sendCsv } from '../utils/http.js';

const POPULATE = [
  { path: 'pollingUnit', select: 'name code address isDemo' },
  { path: 'ward', select: 'name code' },
  { path: 'lga', select: 'name code' },
  { path: 'observer', select: 'fullName agentRef' },
  { path: 'electionEvent', select: 'name date status' },
  { path: 'verification.reviewer', select: 'name role' },
];

function pickContent(body) {
  const out = {};
  for (const k of REPORT_CONTENT_KEYS) if (body[k] !== undefined) out[k] = body[k] === '' ? null : body[k];
  return out;
}

function snapshot(report) {
  const snap = {};
  for (const k of REPORT_CONTENT_KEYS) snap[k] = report[k] ?? null;
  return snap;
}

const isObserver = (u) => u.role === ROLES.FIELD_OBSERVER;

/** Ensures a report exists and the user may read it. */
async function loadReport(req, id) {
  if (!isOid(id)) throw badRequest('Invalid report id');
  const report = await FieldReport.findById(id).populate(POPULATE);
  if (!report) throw notFound('Report not found');
  if (isObserver(req.user)) {
    if (String(report.submittedBy) !== String(req.user._id)) throw forbidden('You can only view your own submissions');
  } else {
    assertInScope(req.user, report);
  }
  return report;
}

function validateForSubmission(data) {
  const missing = [];
  if (!data.arrivalTime) missing.push('time of arrival of INEC officials');
  if (data.inecOfficialsCount == null) missing.push('number of INEC officials');
  if (!data.apcAgentPresent) missing.push('APC party agent present');
  if (!data.bvasPerformance) missing.push('BVAS performance');
  if (!data.transmission) missing.push('transmission');
  if (!data.votingSmoothness) missing.push('how smooth voting was');
  if (data.votersPresent == null) missing.push('number of voters present');
  if (missing.length) throw badRequest(`Complete the following before final submission: ${missing.join(', ')}`);
  if (data.arrivalTime && new Date(data.arrivalTime) > new Date(Date.now() + 5 * 60000)) {
    throw badRequest('Arrival time of INEC officials cannot be in the future');
  }
}

/** Runs all real-time and notification side effects once a report is finally submitted. */
async function announceSubmission(req, report) {
  const populated = await FieldReport.findById(report._id).populate(POPULATE).lean();
  const event = { _id: report.electionEvent };
  const puStatus = await singlePuStatus(event, report.pollingUnit);
  const area = { lga: report.lga, ward: report.ward };
  broadcastOps('report:new', populated, area);
  broadcastOps('pu:status', { pollingUnit: report.pollingUnit, ...puStatus }, area);
  broadcastOps('stats:changed', { reason: 'report' }, area);
  broadcastOps(
    'activity',
    {
      type: 'report.submitted',
      at: populated.submittedAt,
      text: `${populated.reference} submitted for ${populated.pollingUnit.code} (${populated.lga.name})`,
      link: `/reports/${populated._id}`,
    },
    area
  );
  const settings = await getSettingsMap();
  if (settings.notifyOnNewReport) {
    await notifyRoles(
      [ROLES.VERIFICATION_OFFICER, ROLES.STATE_ADMIN, ROLES.SUPER_ADMIN],
      {
        type: 'report.submitted',
        title: `New field report ${populated.reference}`,
        message: `${populated.pollingUnit.name} (${populated.pollingUnit.code}), ${populated.lga.name} LGA — awaiting verification`,
        link: `/verification?report=${populated._id}`,
      },
      { excludeUserId: req.user._id }
    );
  }
  return populated;
}

/* --------------------------------- Read --------------------------------- */

export async function listReports(req, res) {
  const event = await resolveEvent(req.query.event);
  const filter = { electionEvent: event._id };
  if (isObserver(req.user)) {
    filter.submittedBy = req.user._id;
  } else {
    Object.assign(filter, scopeFilter(req.user));
    filter.isFinal = true;
  }
  const { lga, ward, status, q, from, to, verified } = req.query;
  if (lga && isOid(lga)) {
    if (filter.lga && String(filter.lga) !== lga) filter._id = null;
    else filter.lga = lga;
  }
  if (ward && isOid(ward)) {
    if (filter.ward && String(filter.ward) !== ward) filter._id = null;
    else filter.ward = ward;
  }
  if (status && REPORT_STATUSES.includes(status)) filter.status = status;
  if (verified === 'true') filter.status = 'verified';
  if (verified === 'false') filter.status = { $in: ['submitted', 'awaiting_review', 'under_verification'] };
  if (from || to) {
    filter.submittedAt = {};
    if (from) filter.submittedAt.$gte = new Date(from);
    if (to) filter.submittedAt.$lte = new Date(to);
  }
  if (q) filter.reference = new RegExp(escapeRegex(q.trim()), 'i');
  const p = paginate(req.query);
  const [items, total] = await Promise.all([
    FieldReport.find(filter).populate(POPULATE).sort({ submittedAt: -1, updatedAt: -1 }).skip(p.skip).limit(p.limit).select('-original').lean(),
    FieldReport.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, p));
}

export async function getReport(req, res) {
  const report = await loadReport(req, req.params.id);
  const records = isObserver(req.user)
    ? []
    : await VerificationRecord.find({ report: report._id }).populate('reviewer', 'name role').sort({ createdAt: 1 }).lean();
  res.json({ ...report.toObject(), verificationRecords: records });
}

/* -------------------------------- Write -------------------------------- */

export async function createReport(req, res) {
  const agent = await myAgent(req.user);
  const { pollingUnit, action, clientSubmissionId } = req.body;
  if (!agent.pollingUnit || String(agent.pollingUnit._id) !== String(pollingUnit)) {
    throw forbidden('You can only report on your assigned polling unit');
  }
  const event = await resolveEvent(req.body.electionEvent);
  if (event.status === 'closed') throw badRequest('This election event is closed for reporting');

  // Idempotency: a retried submission with the same client id returns the original record.
  if (clientSubmissionId) {
    const prior = await FieldReport.findOne({ clientSubmissionId }).populate(POPULATE);
    if (prior) {
      if (String(prior.submittedBy) !== String(req.user._id)) throw conflict('Submission id already used');
      return res.status(200).json({ ...prior.toObject(), duplicate: true });
    }
  }
  const finalExists = await FieldReport.findOne({ electionEvent: event._id, pollingUnit, observer: agent._id, isFinal: true }).select('reference');
  if (finalExists) {
    throw conflict(`A final report (${finalExists.reference}) has already been submitted for this polling unit. Record an amendment instead.`, {
      existingReportId: finalExists._id,
    });
  }

  const content = pickContent(req.body);
  // One working draft per observer, polling unit and event.
  let report = await FieldReport.findOne({ electionEvent: event._id, pollingUnit, observer: agent._id, status: 'draft' });
  if (report) Object.assign(report, content);
  else {
    report = new FieldReport({
      reference: await reportReference(),
      electionEvent: event._id,
      pollingUnit,
      ward: agent.ward._id,
      lga: agent.lga._id,
      observer: agent._id,
      submittedBy: req.user._id,
      ...content,
      status: 'draft',
    });
  }
  return persist(req, res, report, action, clientSubmissionId, report.isNew ? 201 : 200);
}

export async function updateDraft(req, res) {
  const report = await FieldReport.findById(req.params.id);
  if (!report) throw notFound('Report not found');
  if (String(report.submittedBy) !== String(req.user._id)) throw forbidden('You can only edit your own drafts');
  if (report.status !== 'draft') throw conflict('This report has been submitted. Corrections must be recorded as amendments.');
  if (req.body.clientSubmissionId) {
    const prior = await FieldReport.findOne({ clientSubmissionId: req.body.clientSubmissionId, _id: { $ne: report._id } });
    if (prior) return res.json({ ...(await FieldReport.findById(prior._id).populate(POPULATE)).toObject(), duplicate: true });
  }
  Object.assign(report, pickContent(req.body));
  return persist(req, res, report, req.body.action, req.body.clientSubmissionId, 200);
}

async function persist(req, res, report, action, clientSubmissionId, okStatus) {
  if (action === 'submit') {
    validateForSubmission(report);
    report.status = 'submitted';
    report.isFinal = true;
    report.submittedAt = new Date();
    report.original = snapshot(report);
    if (clientSubmissionId) report.clientSubmissionId = clientSubmissionId;
    try {
      await report.save();
    } catch (err) {
      if (err?.code === 11000) throw conflict('A final report for this polling unit has already been submitted. Duplicate submission prevented.');
      throw err;
    }
    await Agent.updateOne({ _id: report.observer }, { lastActivityAt: new Date() });
    await audit(req, 'report.submitted', { entityType: 'FieldReport', entityId: report._id, entityRef: report.reference, lga: report.lga, ward: report.ward });
    const populated = await announceSubmission(req, report);
    return res.status(okStatus).json(populated);
  }
  await report.save();
  await audit(req, 'report.draft_saved', { entityType: 'FieldReport', entityId: report._id, entityRef: report.reference, lga: report.lga, ward: report.ward });
  res.status(okStatus).json(await FieldReport.findById(report._id).populate(POPULATE).lean());
}

/** Records a correction. The original submission is never modified. */
export async function amendReport(req, res) {
  const report = await FieldReport.findById(req.params.id);
  if (!report) throw notFound('Report not found');
  if (!report.isFinal) throw conflict('Drafts can be edited directly; amendments apply to submitted reports');
  if (isObserver(req.user) && String(report.submittedBy) !== String(req.user._id)) throw forbidden('You can only amend your own reports');
  if (!isObserver(req.user)) assertInScope(req.user, report);

  const changes = [];
  const content = pickContent(req.body);
  for (const [field, to] of Object.entries(content)) {
    const from = report[field] ?? null;
    const norm = (v) => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v));
    if (norm(from) !== norm(to instanceof Date ? to : to)) changes.push({ field, from, to });
  }
  if (!changes.length) throw badRequest('No changes were made');
  for (const c of changes) report[c.field] = c.to;
  report.amendments.push({ by: req.user._id, byName: req.user.name, reason: req.body.reason, changes });
  const prevStatus = report.status;
  // Any amendment returns the report to the review queue.
  report.status = 'awaiting_review';
  await report.save();
  await audit(req, 'report.amended', {
    entityType: 'FieldReport', entityId: report._id, entityRef: report.reference,
    details: { reason: req.body.reason, fields: changes.map((c) => c.field), previousStatus: prevStatus }, lga: report.lga, ward: report.ward,
  });
  const populated = await FieldReport.findById(report._id).populate(POPULATE).lean();
  const area = { lga: report.lga, ward: report.ward };
  broadcastOps('report:updated', populated, area);
  broadcastOps('stats:changed', { reason: 'report' }, area);
  broadcastOps('activity', { type: 'report.amended', at: new Date(), text: `${report.reference} amended — returned to review`, link: `/reports/${report._id}` }, area);
  if (populated.verification?.reviewer) {
    emitToUser(populated.verification.reviewer._id, 'report:updated', populated);
  }
  res.json(populated);
}

export async function exportReports(req, res) {
  const event = await resolveEvent(req.query.event);
  const filter = { electionEvent: event._id, isFinal: true, ...scopeFilter(req.user) };
  if (req.query.status && REPORT_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  const rows = await FieldReport.find(filter).populate(POPULATE).sort({ submittedAt: -1 }).lean();
  await audit(req, 'export.reports', { entityType: 'FieldReport', details: { count: rows.length } });
  sendCsv(res, `field-reports-${Date.now()}.csv`, rows, [
    { label: 'Reference', value: 'reference' },
    { label: 'Election Event', value: (r) => r.electionEvent?.name },
    { label: 'LGA', value: (r) => r.lga?.name },
    { label: 'Ward', value: (r) => r.ward?.name },
    { label: 'PU Code', value: (r) => r.pollingUnit?.code },
    { label: 'Polling Unit', value: (r) => r.pollingUnit?.name },
    { label: 'Observer Ref', value: (r) => r.observer?.agentRef },
    { label: 'INEC Officials Arrival', value: 'arrivalTime' },
    { label: 'INEC Officials (No.)', value: 'inecOfficialsCount' },
    { label: 'APC Agent Present', value: 'apcAgentPresent' },
    { label: 'BVAS Performance', value: 'bvasPerformance' },
    { label: 'Accreditation Challenges', value: 'accreditationChallenges' },
    { label: 'Transmission', value: 'transmission' },
    { label: 'Voting Smoothness', value: 'votingSmoothness' },
    { label: 'Voters Present', value: 'votersPresent' },
    { label: 'Observations / Suggestions', value: 'observations' },
    { label: 'Submitted At', value: 'submittedAt' },
    { label: 'Verification Status', value: (r) => REPORT_STATUS_LABELS[r.status] },
    { label: 'Amendments', value: (r) => r.amendments?.length || 0 },
    { label: 'Demonstration Record', value: (r) => (r.isDemo ? 'YES' : 'NO') },
  ]);
}
