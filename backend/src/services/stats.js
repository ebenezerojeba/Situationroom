import mongoose from 'mongoose';
import { LGA, Ward, PollingUnit, Agent, FieldReport, Incident, ElectionEvent, Setting } from '../models/index.js';
import {
  PENDING_REPORT_STATUSES, FINAL_REPORT_STATUSES, OPEN_INCIDENT_STATUSES, PU_STATUS,
} from '../config/constants.js';
import { badRequest, notFound } from '../utils/http.js';

const { ObjectId } = mongoose.Types;
export const oid = (v) => (v instanceof ObjectId ? v : new ObjectId(String(v)));
export const isOid = (v) => !!v && ObjectId.isValid(String(v));

/** Resolves the election event from an id, falling back to the configured default / active event. */
export async function resolveEvent(eventId) {
  if (eventId) {
    if (!isOid(eventId)) throw badRequest('Invalid election event id');
    const ev = await ElectionEvent.findById(eventId).lean();
    if (!ev) throw notFound('Election event not found');
    return ev;
  }
  const setting = await Setting.findOne({ key: 'activeElectionEvent' }).lean();
  if (setting?.value && isOid(setting.value)) {
    const ev = await ElectionEvent.findById(setting.value).lean();
    if (ev) return ev;
  }
  const ev =
    (await ElectionEvent.findOne({ isDefault: true }).lean()) ||
    (await ElectionEvent.findOne({ status: 'active' }).sort({ date: -1 }).lean()) ||
    (await ElectionEvent.findOne().sort({ date: -1 }).lean());
  if (!ev) throw notFound('No election event has been configured');
  return ev;
}

/** Normalises a scope filter ({lga} or {ward}) into ObjectIds suitable for aggregation $match. */
function normScope(scope = {}) {
  const out = {};
  if (scope.lga) out.lga = oid(scope.lga);
  if (scope.ward) out.ward = oid(scope.ward);
  return out;
}

function dateRange(field, { from, to } = {}) {
  if (!from && !to) return {};
  const r = {};
  if (from) r.$gte = new Date(from);
  if (to) r.$lte = new Date(to);
  return { [field]: r };
}

export async function computeOverview({ event, scope = {}, from, to }) {
  const s = normScope(scope);
  const evId = event._id;
  const reportMatch = { electionEvent: evId, isFinal: true, ...s, ...dateRange('submittedAt', { from, to }) };
  const incidentMatch = { electionEvent: evId, ...s, ...dateRange('createdAt', { from, to }) };

  const [lgas, wards, pollingUnits, agentsRegistered, agentsCheckedIn, reportStatus, reportingPUs, incidentStatus, lastReport, lastIncident] =
    await Promise.all([
      s.ward ? 1 : s.lga ? 1 : LGA.countDocuments(),
      s.ward ? 1 : Ward.countDocuments(s.lga ? { lga: s.lga } : {}),
      PollingUnit.countDocuments(s),
      Agent.countDocuments({ ...s, type: 'observer', status: 'active' }),
      Agent.countDocuments({ ...s, type: 'observer', status: 'active', 'checkIns.electionEvent': evId }),
      FieldReport.aggregate([{ $match: reportMatch }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      FieldReport.distinct('pollingUnit', reportMatch),
      Incident.aggregate([{ $match: incidentMatch }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      FieldReport.findOne({ electionEvent: evId, ...s }).sort({ updatedAt: -1 }).select('updatedAt').lean(),
      Incident.findOne({ electionEvent: evId, ...s }).sort({ updatedAt: -1 }).select('updatedAt').lean(),
    ]);

  const rs = Object.fromEntries(reportStatus.map((r) => [r._id, r.n]));
  const is = Object.fromEntries(incidentStatus.map((r) => [r._id, r.n]));
  const sum = (obj, keys) => keys.reduce((a, k) => a + (obj[k] || 0), 0);
  const reportsReceived = sum(rs, FINAL_REPORT_STATUSES);
  const pusReporting = reportingPUs.length;
  const times = [lastReport?.updatedAt, lastIncident?.updatedAt].filter(Boolean).map((d) => new Date(d).getTime());

  return {
    lgas,
    wards,
    pollingUnits,
    agentsRegistered,
    agentsCheckedIn,
    pusReporting,
    pusNotReporting: Math.max(0, pollingUnits - pusReporting),
    coveragePct: pollingUnits ? +((pusReporting / pollingUnits) * 100).toFixed(1) : 0,
    reportsReceived,
    reportsAwaiting: sum(rs, PENDING_REPORT_STATUSES),
    reportsVerified: rs.verified || 0,
    reportsRejected: rs.rejected || 0,
    reportsByStatus: rs,
    openIncidents: sum(is, OPEN_INCIDENT_STATUSES),
    resolvedIncidents: sum(is, ['resolved', 'closed']),
    incidentsByStatus: is,
    lastDatabaseUpdate: times.length ? new Date(Math.max(...times)) : null,
  };
}

/** Per-LGA (or per-ward when grouped by ward) operational comparison. */
export async function coverageBy({ event, scope = {}, groupBy = 'lga', lgaId, from, to }) {
  const s = normScope(scope);
  if (lgaId) s.lga = oid(lgaId);
  const evId = event._id;
  const key = groupBy === 'ward' ? 'ward' : 'lga';
  const reportMatch = { electionEvent: evId, isFinal: true, ...s, ...dateRange('submittedAt', { from, to }) };

  const [units, reports, incidents, agents] = await Promise.all([
    PollingUnit.aggregate([{ $match: s }, { $group: { _id: `$${key}`, pus: { $sum: 1 } } }]),
    FieldReport.aggregate([
      { $match: reportMatch },
      {
        $group: {
          _id: `$${key}`,
          reports: { $sum: 1 },
          verified: { $sum: { $cond: [{ $eq: ['$status', 'verified'] }, 1, 0] } },
          awaiting: { $sum: { $cond: [{ $in: ['$status', PENDING_REPORT_STATUSES] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
          pusSet: { $addToSet: '$pollingUnit' },
        },
      },
      { $project: { reports: 1, verified: 1, awaiting: 1, rejected: 1, reporting: { $size: '$pusSet' } } },
    ]),
    Incident.aggregate([
      { $match: { electionEvent: evId, ...s, ...dateRange('createdAt', { from, to }) } },
      {
        $group: {
          _id: `$${key}`,
          incidents: { $sum: 1 },
          open: { $sum: { $cond: [{ $in: ['$status', OPEN_INCIDENT_STATUSES] }, 1, 0] } },
        },
      },
    ]),
    Agent.aggregate([
      { $match: { ...s, type: 'observer', status: 'active' } },
      {
        $group: {
          _id: `$${key}`,
          agents: { $sum: 1 },
          checkedIn: { $sum: { $cond: [{ $in: [evId, { $ifNull: ['$checkIns.electionEvent', []] }] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const Model = key === 'ward' ? Ward : LGA;
  const docs = await Model.find(key === 'ward' ? (s.lga ? { lga: s.lga } : s.ward ? { _id: s.ward } : {}) : s.lga ? { _id: s.lga } : {})
    .select('name code')
    .sort({ name: 1 })
    .lean();
  const idx = (arr) => Object.fromEntries(arr.map((a) => [String(a._id), a]));
  const u = idx(units), r = idx(reports), inc = idx(incidents), ag = idx(agents);

  return docs.map((d) => {
    const id = String(d._id);
    const pus = u[id]?.pus || 0;
    const reporting = r[id]?.reporting || 0;
    return {
      _id: d._id,
      name: d.name,
      code: d.code,
      pollingUnits: pus,
      reporting,
      notReporting: Math.max(0, pus - reporting),
      coveragePct: pus ? +((reporting / pus) * 100).toFixed(1) : 0,
      reports: r[id]?.reports || 0,
      verified: r[id]?.verified || 0,
      awaiting: r[id]?.awaiting || 0,
      rejected: r[id]?.rejected || 0,
      incidents: inc[id]?.incidents || 0,
      openIncidents: inc[id]?.open || 0,
      agents: ag[id]?.agents || 0,
      checkedIn: ag[id]?.checkedIn || 0,
    };
  });
}

/** Reports received bucketed by hour (or day when the range is long). */
export async function reportsOverTime({ event, scope = {}, from, to }) {
  const s = normScope(scope);
  const match = { electionEvent: event._id, isFinal: true, ...s, ...dateRange('submittedAt', { from, to }) };
  const bounds = await FieldReport.aggregate([
    { $match: match },
    { $group: { _id: null, min: { $min: '$submittedAt' }, max: { $max: '$submittedAt' } } },
  ]);
  if (!bounds.length) return { unit: 'hour', series: [] };
  const spanHours = (bounds[0].max - bounds[0].min) / 36e5;
  const unit = spanHours > 72 ? 'day' : 'hour';
  const rows = await FieldReport.aggregate([
    { $match: match },
    {
      $group: {
        _id: { $dateTrunc: { date: '$submittedAt', unit, timezone: 'Africa/Lagos' } },
        received: { $sum: 1 },
        verified: { $sum: { $cond: [{ $eq: ['$status', 'verified'] }, 1, 0] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  let cumulative = 0;
  return {
    unit,
    series: rows.map((r) => {
      cumulative += r.received;
      return { bucket: r._id, received: r.received, verified: r.verified, cumulative };
    }),
  };
}

export async function incidentBreakdown({ event, scope = {}, from, to }) {
  const s = normScope(scope);
  const match = { electionEvent: event._id, ...s, ...dateRange('createdAt', { from, to }) };
  const [byCategory, byPriority, byStatus, resolution] = await Promise.all([
    Incident.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$category',
          total: { $sum: 1 },
          open: { $sum: { $cond: [{ $in: ['$status', OPEN_INCIDENT_STATUSES] }, 1, 0] } },
          resolved: { $sum: { $cond: [{ $in: ['$status', ['resolved', 'closed']] }, 1, 0] } },
        },
      },
      { $sort: { total: -1 } },
    ]),
    Incident.aggregate([{ $match: match }, { $group: { _id: '$priority', n: { $sum: 1 } } }]),
    Incident.aggregate([{ $match: match }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Incident.aggregate([
      { $match: { ...match, resolvedAt: { $ne: null } } },
      { $project: { mins: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 60000] } } },
      { $group: { _id: null, avg: { $avg: '$mins' }, n: { $sum: 1 } } },
    ]),
  ]);
  return {
    byCategory,
    byPriority: Object.fromEntries(byPriority.map((r) => [r._id, r.n])),
    byStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.n])),
    avgResolutionMinutes: resolution[0] ? Math.round(resolution[0].avg) : null,
    resolvedCount: resolution[0]?.n || 0,
  };
}

export async function checkInStats({ event, scope = {} }) {
  const s = normScope(scope);
  const base = { ...s, type: 'observer' };
  const [active, inactive, checked, timeline] = await Promise.all([
    Agent.countDocuments({ ...base, status: 'active' }),
    Agent.countDocuments({ ...base, status: 'inactive' }),
    Agent.countDocuments({ ...base, status: 'active', 'checkIns.electionEvent': event._id }),
    Agent.aggregate([
      { $match: { ...base, 'checkIns.electionEvent': event._id } },
      { $unwind: '$checkIns' },
      { $match: { 'checkIns.electionEvent': event._id } },
      { $group: { _id: { $dateTrunc: { date: '$checkIns.at', unit: 'hour', timezone: 'Africa/Lagos' } }, n: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  let cumulative = 0;
  return {
    registered: active,
    inactive,
    checkedIn: checked,
    notCheckedIn: Math.max(0, active - checked),
    checkInPct: active ? +((checked / active) * 100).toFixed(1) : 0,
    timeline: timeline.map((t) => ((cumulative += t.n), { bucket: t._id, checkIns: t.n, cumulative })),
  };
}

/**
 * Computes each polling unit's reporting status for the event:
 * incident (open incident documented) > verified > awaiting verification > no report.
 */
export async function pollingUnitStatuses({ event, puIds }) {
  const ids = puIds.map(oid);
  const [reports, incidents] = await Promise.all([
    FieldReport.aggregate([
      { $match: { electionEvent: event._id, isFinal: true, pollingUnit: { $in: ids } } },
      {
        $group: {
          _id: '$pollingUnit',
          count: { $sum: 1 },
          verified: { $sum: { $cond: [{ $eq: ['$status', 'verified'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $in: ['$status', PENDING_REPORT_STATUSES] }, 1, 0] } },
          lastSubmittedAt: { $max: '$submittedAt' },
        },
      },
    ]),
    Incident.aggregate([
      { $match: { electionEvent: event._id, pollingUnit: { $in: ids }, status: { $in: OPEN_INCIDENT_STATUSES } } },
      { $group: { _id: '$pollingUnit', open: { $sum: 1 } } },
    ]),
  ]);
  const r = Object.fromEntries(reports.map((x) => [String(x._id), x]));
  const inc = Object.fromEntries(incidents.map((x) => [String(x._id), x.open]));
  const out = {};
  for (const id of ids) {
    const k = String(id);
    const rep = r[k];
    let status = PU_STATUS.NONE;
    if (inc[k]) status = PU_STATUS.INCIDENT;
    else if (rep?.verified) status = PU_STATUS.VERIFIED;
    else if (rep?.count) status = PU_STATUS.AWAITING;
    out[k] = {
      status,
      reports: rep?.count || 0,
      verifiedReports: rep?.verified || 0,
      openIncidents: inc[k] || 0,
      lastReportAt: rep?.lastSubmittedAt || null,
    };
  }
  return out;
}

export async function singlePuStatus(event, puId) {
  const map = await pollingUnitStatuses({ event, puIds: [puId] });
  return map[String(puId)];
}

/** Summaries of the Polling Units Monitor's Report Sheet answers (final reports only). */
export async function monitorSheetStats({ event, scope = {}, from, to }) {
  const s = normScope(scope);
  const match = { electionEvent: event._id, isFinal: true, ...s, ...dateRange('submittedAt', { from, to }) };
  const countBy = (field) =>
    FieldReport.aggregate([{ $match: { ...match, [field]: { $ne: null } } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
  const [bvas, transmission, smoothness, apcAgent, totals] = await Promise.all([
    countBy('bvasPerformance'),
    countBy('transmission'),
    countBy('votingSmoothness'),
    countBy('apcAgentPresent'),
    FieldReport.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          votersPresent: { $sum: { $ifNull: ['$votersPresent', 0] } },
          inecOfficials: { $sum: { $ifNull: ['$inecOfficialsCount', 0] } },
          withChallenges: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$accreditationChallenges', ''] } }, 0] }, 1, 0] } },
          sheetReports: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$bvasPerformance', null] }, null] }, 1, 0] } },
        },
      },
    ]),
  ]);
  const obj = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.n]));
  const t = totals[0] || {};
  return {
    sheetReports: t.sheetReports || 0,
    bvasPerformance: obj(bvas),
    transmission: obj(transmission),
    votingSmoothness: obj(smoothness),
    apcAgentPresent: obj(apcAgent),
    votersPresent: t.votersPresent || 0,
    inecOfficials: t.inecOfficials || 0,
    reportsWithChallenges: t.withChallenges || 0,
  };
}
