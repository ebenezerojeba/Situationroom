import { FieldReport, Incident, AuditLog } from '../models/index.js';
import { scopeFilter } from '../middleware/scope.js';
import {
  resolveEvent, computeOverview, coverageBy, reportsOverTime, incidentBreakdown, checkInStats, monitorSheetStats, isOid,
} from '../services/stats.js';
import { buildSnapshot, executiveSummary } from '../services/snapshot.js';
import { renderSituationReportPdf } from '../services/pdf.js';
import { audit } from '../services/audit.js';
import { ROLES, ROLE_LABELS } from '../config/roles.js';
import { INCIDENT_CATEGORY_LABELS } from '../config/constants.js';
import { badRequest, sendCsv, paginate, pageResult, escapeRegex } from '../utils/http.js';

const ADMIN_ENTITY_TYPES = ['ElectionEvent', 'Setting', 'User', 'Import', 'LGA', 'Ward', 'PollingUnit', 'System'];
const TIMELINE_ACTIONS = [
  'report.submitted', 'report.amended', 'verification.verify', 'verification.reject', 'verification.start_review',
  'incident.created', 'incident.assigned', 'incident.status_changed', 'agent.checked_in', 'sitrep.generated',
];

function scopedAuditFilter(user) {
  const sc = scopeFilter(user);
  return sc.lga ? { lga: sc.lga } : sc.ward ? { ward: sc.ward } : {};
}

function parseRange(q) {
  const from = q.from ? new Date(q.from) : undefined;
  const to = q.to ? new Date(q.to) : undefined;
  if ((from && isNaN(from)) || (to && isNaN(to))) throw badRequest('Invalid date range');
  if (from && to && from > to) throw badRequest('Start date must be before end date');
  return { from, to };
}

export async function overview(req, res) {
  const event = await resolveEvent(req.query.event);
  const scope = scopeFilter(req.user);
  const sw = scopedAuditFilter(req.user);
  const statewide = !scope.lga && !scope.ward;
  const [stats, lgaRows, overTime, incidents, checkins, recentReports, recentIncidents, timeline, adminUpdates] = await Promise.all([
    computeOverview({ event, scope }),
    coverageBy({ event, scope, groupBy: statewide ? 'lga' : 'ward', lgaId: scope.lga }),
    reportsOverTime({ event, scope }),
    incidentBreakdown({ event, scope }),
    checkInStats({ event, scope }),
    FieldReport.find({ electionEvent: event._id, isFinal: true, ...scope })
      .populate('pollingUnit', 'name code')
      .populate('lga', 'name')
      .populate('observer', 'agentRef')
      .select('reference status submittedAt pollingUnit lga observer isDemo')
      .sort({ submittedAt: -1 })
      .limit(8)
      .lean(),
    Incident.find({ electionEvent: event._id, ...scope })
      .populate('pollingUnit', 'code')
      .populate('lga', 'name')
      .select('reference title category priority status confirmation createdAt pollingUnit lga isDemo')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    AuditLog.find({ action: { $in: TIMELINE_ACTIONS }, ...sw }).sort({ createdAt: -1 }).limit(15).select('action actorName actorRole entityRef entityType entityId createdAt').lean(),
    statewide
      ? AuditLog.find({ entityType: { $in: ADMIN_ENTITY_TYPES }, action: { $nin: ['auth.login', 'auth.login_failed'] } })
          .sort({ createdAt: -1 })
          .limit(6)
          .select('action actorName actorRole entityRef entityType createdAt details')
          .lean()
      : [],
  ]);
  res.json({
    event,
    stats,
    coverage: { groupBy: statewide ? 'lga' : 'ward', rows: lgaRows },
    overTime,
    incidents,
    checkins,
    recentReports,
    recentIncidents,
    timeline,
    adminUpdates,
    generatedAt: new Date(),
  });
}

export async function analytics(req, res) {
  const event = await resolveEvent(req.query.event);
  const scope = scopeFilter(req.user);
  const { from, to } = parseRange(req.query);
  const lgaId = req.query.lga && isOid(req.query.lga) ? req.query.lga : scope.lga;
  if (scope.lga && lgaId && String(scope.lga) !== String(lgaId)) throw badRequest('LGA is outside your authorised scope');
  const [stats, byLga, byWard, overTime, incidents, checkins, outstanding, monitorSheet] = await Promise.all([
    computeOverview({ event, scope, from, to }),
    coverageBy({ event, scope, groupBy: 'lga', from, to }),
    lgaId || scope.ward ? coverageBy({ event, scope, groupBy: 'ward', lgaId, from, to }) : [],
    reportsOverTime({ event, scope, from, to }),
    incidentBreakdown({ event, scope, from, to }),
    checkInStats({ event, scope }),
    FieldReport.countDocuments({ electionEvent: event._id, isFinal: true, status: { $in: ['submitted', 'awaiting_review', 'under_verification'] }, ...scope }),
    monitorSheetStats({ event, scope, from, to }),
  ]);
  res.json({ event, range: { from, to }, stats, byLga, byWard, overTime, incidents, checkins, outstandingReports: outstanding, monitorSheet });
}

export async function analyticsCsv(req, res) {
  const event = await resolveEvent(req.query.event);
  const scope = scopeFilter(req.user);
  const { from, to } = parseRange(req.query);
  const dataset = req.query.dataset || 'lga';
  await audit(req, 'export.analytics_csv', { entityType: 'Analytics', details: { dataset, from, to } });
  if (dataset === 'lga' || dataset === 'ward') {
    const rows = await coverageBy({ event, scope, groupBy: dataset, lgaId: req.query.lga && isOid(req.query.lga) ? req.query.lga : scope.lga, from, to });
    return sendCsv(res, `coverage-by-${dataset}-${Date.now()}.csv`, rows, [
      { label: dataset === 'lga' ? 'LGA' : 'Ward', value: 'name' },
      { label: 'Code', value: 'code' },
      { label: 'Polling Units', value: 'pollingUnits' },
      { label: 'PUs Reporting', value: 'reporting' },
      { label: 'PUs Not Reporting', value: 'notReporting' },
      { label: 'Coverage %', value: 'coveragePct' },
      { label: 'Reports', value: 'reports' },
      { label: 'Verified', value: 'verified' },
      { label: 'Awaiting Review', value: 'awaiting' },
      { label: 'Rejected', value: 'rejected' },
      { label: 'Incidents', value: 'incidents' },
      { label: 'Open Incidents', value: 'openIncidents' },
      { label: 'Agents', value: 'agents' },
      { label: 'Checked In', value: 'checkedIn' },
    ]);
  }
  if (dataset === 'timeline') {
    const t = await reportsOverTime({ event, scope, from, to });
    return sendCsv(res, `reports-over-time-${Date.now()}.csv`, t.series, [
      { label: `Period (${t.unit})`, value: 'bucket' },
      { label: 'Received', value: 'received' },
      { label: 'Verified', value: 'verified' },
      { label: 'Cumulative', value: 'cumulative' },
    ]);
  }
  if (dataset === 'incidents') {
    const b = await incidentBreakdown({ event, scope, from, to });
    return sendCsv(res, `incident-distribution-${Date.now()}.csv`, b.byCategory, [
      { label: 'Category', value: (r) => INCIDENT_CATEGORY_LABELS[r._id] || r._id },
      { label: 'Total', value: 'total' },
      { label: 'Open', value: 'open' },
      { label: 'Resolved/Closed', value: 'resolved' },
    ]);
  }
  throw badRequest('Unknown dataset. Use lga, ward, timeline or incidents.');
}

export async function analyticsPdf(req, res) {
  const event = await resolveEvent(req.query.event);
  const scope = scopeFilter(req.user);
  const { from, to } = parseRange(req.query);
  const snapshot = await buildSnapshot({ event, scope, from, to });
  await audit(req, 'export.analytics_pdf', { entityType: 'Analytics', details: { from, to } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="analytics-${Date.now()}.pdf"`);
  renderSituationReportPdf(res, {
    reference: 'ANALYTICS EXPORT',
    title: 'Operational Analytics Export',
    snapshot,
    summary: executiveSummary(snapshot),
    preparedByName: req.user.name,
    preparedByRole: req.user.role,
    preparedByRoleLabel: ROLE_LABELS[req.user.role],
    containsDemoData: snapshot.containsDemoData,
  });
}

export async function auditLogs(req, res) {
  const p = paginate(req.query);
  const filter = {};
  if (req.query.action) filter.action = new RegExp('^' + escapeRegex(req.query.action), 'i');
  if (req.query.entityType) filter.entityType = req.query.entityType;
  if (req.query.actor && isOid(req.query.actor)) filter.actor = req.query.actor;
  if (req.query.q) filter.$or = [{ entityRef: new RegExp(escapeRegex(req.query.q), 'i') }, { actorName: new RegExp(escapeRegex(req.query.q), 'i') }];
  if (req.query.from || req.query.to) {
    const { from, to } = parseRange(req.query);
    filter.createdAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  }
  // State admins do not see super-admin-only membership audit entries.
  if (req.user.role !== ROLES.SUPER_ADMIN) filter.entityType = filter.entityType && filter.entityType !== 'PartyMembershipRecord' ? filter.entityType : { $ne: 'PartyMembershipRecord' };
  const [items, total, actions] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    AuditLog.countDocuments(filter),
    AuditLog.distinct('entityType'),
  ]);
  res.json({ ...pageResult(items, total, p), entityTypes: actions.filter(Boolean).filter((t) => req.user.role === ROLES.SUPER_ADMIN || t !== 'PartyMembershipRecord') });
}

