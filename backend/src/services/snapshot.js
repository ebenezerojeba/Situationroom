import { Incident, LGA, Ward, FieldReport } from '../models/index.js';
import { computeOverview, coverageBy, incidentBreakdown, monitorSheetStats, oid } from './stats.js';
import { OPEN_INCIDENT_STATUSES, INCIDENT_CATEGORY_LABELS } from '../config/constants.js';

const PRIORITY_RANK = { critical: 0, high: 1, medium: 2, low: 3 };

/** Builds the full statistical snapshot used by situation reports and analytics PDF exports. */
export async function buildSnapshot({ event, scope = {}, from, to }) {
  const effScope = { ...scope };
  let scopeLabel = '';
  if (effScope.ward) {
    const w = await Ward.findById(effScope.ward).populate('lga', 'name').lean();
    scopeLabel = `${w?.name}, ${w?.lga?.name} LGA`;
  } else if (effScope.lga) {
    const l = await LGA.findById(effScope.lga).lean();
    scopeLabel = `${l?.name} LGA`;
  }
  const groupBy = effScope.lga || effScope.ward ? 'ward' : 'lga';

  const [overview, rows, incidents, outstanding, demoCount, monitorSheet] = await Promise.all([
    computeOverview({ event, scope: effScope, from, to }),
    coverageBy({ event, scope: effScope, groupBy, lgaId: effScope.lga, from, to }),
    incidentBreakdown({ event, scope: effScope, from, to }),
    Incident.find({
      electionEvent: event._id,
      status: { $in: OPEN_INCIDENT_STATUSES },
      ...(effScope.lga ? { lga: oid(effScope.lga) } : {}),
      ...(effScope.ward ? { ward: oid(effScope.ward) } : {}),
      ...(from || to ? { createdAt: { ...(from ? { $gte: new Date(from) } : {}), ...(to ? { $lte: new Date(to) } : {}) } } : {}),
    })
      .populate('pollingUnit', 'code')
      .populate('lga', 'name')
      .select('reference title priority status confirmation pollingUnit lga createdAt isDemo')
      .lean(),
    FieldReport.countDocuments({ electionEvent: event._id, isDemo: true }),
    monitorSheetStats({ event, scope: effScope, from, to }),
  ]);

  outstanding.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || new Date(a.createdAt) - new Date(b.createdAt));

  const notReporting = [...rows].filter((r) => r.pollingUnits > 0).sort((a, b) => a.coveragePct - b.coveragePct).slice(0, 5);

  return {
    generatedAt: new Date(),
    event: { _id: event._id, name: event.name, date: event.date, isDemo: !!event.isDemo },
    period: { start: from ? new Date(from) : null, end: to ? new Date(to) : new Date() },
    scopeLabel,
    groupLabel: groupBy === 'ward' ? 'Ward' : 'LGA',
    overview,
    lgaRows: rows,
    incidents,
    monitorSheet,
    outstanding: outstanding.slice(0, 40).map((i) => ({
      reference: i.reference,
      title: i.title,
      priority: i.priority,
      status: i.status,
      confirmation: i.confirmation,
      pu: i.pollingUnit?.code,
      lga: i.lga?.name,
      createdAt: i.createdAt,
    })),
    outstandingTotal: outstanding.length,
    notReporting,
    containsDemoData: !!event.isDemo || demoCount > 0,
  };
}

/** Factual executive summary derived only from snapshot figures. */
export function executiveSummary(s) {
  const o = s.overview;
  const area = s.scopeLabel || 'Lagos State';
  const parts = [];
  parts.push(
    `As at ${new Date(s.generatedAt).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short', year: 'numeric' })} WAT, ` +
      `${o.pusReporting.toLocaleString()} of ${o.pollingUnits.toLocaleString()} polling units in ${area} (${o.coveragePct}%) have submitted at least one field report for ${s.event.name}; ` +
      `${o.pusNotReporting.toLocaleString()} polling units are yet to report.`
  );
  parts.push(
    `A total of ${o.reportsReceived.toLocaleString()} reports have been received: ${o.reportsVerified.toLocaleString()} verified, ` +
      `${o.reportsAwaiting.toLocaleString()} awaiting or under review, and ${o.reportsRejected.toLocaleString()} rejected following review.`
  );
  parts.push(`${o.agentsCheckedIn.toLocaleString()} of ${o.agentsRegistered.toLocaleString()} registered field observers have checked in.`);
  if (o.openIncidents + o.resolvedIncidents > 0) {
    const top = s.incidents.byCategory[0];
    parts.push(
      `${(o.openIncidents + o.resolvedIncidents).toLocaleString()} administrative incidents have been documented, of which ${o.openIncidents.toLocaleString()} remain open and ` +
        `${o.resolvedIncidents.toLocaleString()} are resolved or closed.` +
        (top ? ` The most frequently documented category is "${INCIDENT_CATEGORY_LABELS[top._id] || top._id}" (${top.total}).` : '')
    );
  } else parts.push('No administrative incidents have been documented.');
  if (s.notReporting.length && s.notReporting[0].coveragePct < 100) {
    parts.push(
      `Lowest reporting coverage: ${s.notReporting.slice(0, 3).map((r) => `${r.name} (${r.coveragePct}%)`).join(', ')}.`
    );
  }
  return parts.join(' ');
}
