import { LGA, Ward, PollingUnit, Agent, FieldReport, Incident } from '../models/index.js';
import { scopeFilter, assertInScope } from '../middleware/scope.js';
import { resolveEvent, coverageBy, pollingUnitStatuses, isOid } from '../services/stats.js';
import { audit } from '../services/audit.js';
import { badRequest, conflict, notFound, paginate, pageResult, escapeRegex, sendCsv } from '../utils/http.js';
import { PU_STATUS } from '../config/constants.js';
import { ROLES } from '../config/roles.js';

/** Field observers may only see geography relevant to their own assignment. */
function geoScope(user) {
  if (user.role === ROLES.FIELD_OBSERVER) return {};
  return scopeFilter(user);
}

/* ------------------------------- LGAs ------------------------------- */

export async function listLgas(req, res) {
  const event = await resolveEvent(req.query.event);
  const scope = scopeFilter(req.user);
  const lgaRows = await coverageBy({ event, scope, groupBy: 'lga' });
  const lgas = await LGA.find(scope.lga ? { _id: scope.lga } : {}).sort({ name: 1 }).lean();
  const wardCounts = await Ward.aggregate([{ $group: { _id: '$lga', n: { $sum: 1 } } }]);
  const wc = Object.fromEntries(wardCounts.map((w) => [String(w._id), w.n]));
  const stats = Object.fromEntries(lgaRows.map((r) => [String(r._id), r]));
  res.json({
    event: { _id: event._id, name: event.name },
    items: lgas.map((l) => ({ ...l, wards: wc[String(l._id)] || 0, stats: stats[String(l._id)] || null })),
  });
}

export async function getLga(req, res) {
  const lga = await LGA.findById(req.params.id).lean();
  if (!lga) throw notFound('LGA not found');
  assertInScope(req.user, { lga: lga._id, ward: req.user.assignedWard });
  const event = await resolveEvent(req.query.event);
  const scope = scopeFilter(req.user);
  const wards = await coverageBy({ event, scope, groupBy: 'ward', lgaId: lga._id });
  res.json({ ...lga, wards });
}

export async function updateLga(req, res) {
  const lga = await LGA.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!lga) throw notFound('LGA not found');
  await audit(req, 'lga.updated', { entityType: 'LGA', entityId: lga._id, entityRef: lga.name, details: req.body, lga: lga._id });
  res.json(lga);
}

/* ------------------------------- Wards ------------------------------- */

export async function listWards(req, res) {
  const filter = { ...geoScope(req.user) };
  if (filter.ward) {
    filter._id = filter.ward;
    delete filter.ward;
  }
  if (req.query.lga) {
    if (!isOid(req.query.lga)) throw badRequest('Invalid LGA id');
    if (filter.lga && String(filter.lga) !== req.query.lga) return res.json({ ...pageResult([], 0, paginate(req.query)) });
    filter.lga = req.query.lga;
  }
  if (req.query.q) filter.$or = [{ name: new RegExp(escapeRegex(req.query.q), 'i') }, { code: new RegExp(escapeRegex(req.query.q), 'i') }];
  const p = paginate({ ...req.query, limit: req.query.limit || 200 });
  const [items, total] = await Promise.all([
    Ward.find(filter).populate('lga', 'name code').sort({ code: 1 }).skip(p.skip).limit(p.limit).lean(),
    Ward.countDocuments(filter),
  ]);
  const puCounts = await PollingUnit.aggregate([
    { $match: { ward: { $in: items.map((w) => w._id) } } },
    { $group: { _id: '$ward', n: { $sum: 1 } } },
  ]);
  const pc = Object.fromEntries(puCounts.map((x) => [String(x._id), x.n]));
  res.json(pageResult(items.map((w) => ({ ...w, pollingUnits: pc[String(w._id)] || 0 })), total, p));
}

export async function wardDetail(req, res) {
  const ward = await Ward.findById(req.params.id).populate('lga', 'name code').lean();
  if (!ward) throw notFound('Ward not found');
  assertInScope(req.user, { lga: ward.lga._id, ward: ward._id });
  const event = await resolveEvent(req.query.event);
  const units = await PollingUnit.find({ ward: ward._id }).sort({ code: 1 }).lean();
  const statuses = await pollingUnitStatuses({ event, puIds: units.map((u) => u._id) });
  res.json({ ...ward, pollingUnits: units.map((u) => ({ ...u, reporting: statuses[String(u._id)] })) });
}

export async function createWard(req, res) {
  const lga = await LGA.findById(req.body.lga);
  if (!lga) throw badRequest('Selected LGA does not exist');
  const ward = await Ward.create({ ...req.body, dataSource: 'manual' });
  await audit(req, 'ward.created', { entityType: 'Ward', entityId: ward._id, entityRef: ward.code, lga: lga._id });
  res.status(201).json(ward);
}

export async function updateWard(req, res) {
  const ward = await Ward.findById(req.params.id);
  if (!ward) throw notFound('Ward not found');
  if (req.body.lga && String(req.body.lga) !== String(ward.lga)) {
    const hasUnits = await PollingUnit.exists({ ward: ward._id });
    if (hasUnits) throw conflict('Cannot move a ward that has polling units to another LGA');
  }
  Object.assign(ward, req.body);
  await ward.save();
  await audit(req, 'ward.updated', { entityType: 'Ward', entityId: ward._id, entityRef: ward.code, details: req.body, lga: ward.lga });
  res.json(ward);
}

export async function deleteWard(req, res) {
  const ward = await Ward.findById(req.params.id);
  if (!ward) throw notFound('Ward not found');
  if (await PollingUnit.exists({ ward: ward._id })) throw conflict('Ward has polling units. Remove or reassign them first.');
  await ward.deleteOne();
  await audit(req, 'ward.deleted', { entityType: 'Ward', entityId: ward._id, entityRef: ward.code, lga: ward.lga });
  res.json({ ok: true });
}

/* --------------------------- Polling units --------------------------- */

async function buildPuFilter(req) {
  const filter = { ...geoScope(req.user) };
  const { lga, ward, q, verifiedLocation } = req.query;
  if (lga) {
    if (!isOid(lga)) throw badRequest('Invalid LGA id');
    if (filter.lga && String(filter.lga) !== lga) filter._id = null;
    else filter.lga = lga;
  }
  if (ward) {
    if (!isOid(ward)) throw badRequest('Invalid ward id');
    if (filter.ward && String(filter.ward) !== ward) filter._id = null;
    else filter.ward = ward;
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [{ name: rx }, { code: rx }, { address: rx }];
  }
  if (verifiedLocation === 'true') filter['location.verified'] = true;
  return filter;
}

/**
 * Polling-unit directory. Status filtering is applied over computed per-event statuses,
 * so the full matching set is evaluated before pagination.
 */
export async function listPollingUnits(req, res) {
  const event = await resolveEvent(req.query.event);
  const filter = await buildPuFilter(req);
  const p = paginate(req.query);
  const statusFilter = req.query.status && Object.values(PU_STATUS).includes(req.query.status) ? req.query.status : null;

  let items;
  let total;
  let statuses;
  if (statusFilter) {
    const all = await PollingUnit.find(filter).select('_id').sort({ code: 1 }).lean();
    statuses = await pollingUnitStatuses({ event, puIds: all.map((u) => u._id) });
    const matching = all.filter((u) => statuses[String(u._id)].status === statusFilter).map((u) => u._id);
    total = matching.length;
    const pageIds = matching.slice(p.skip, p.skip + p.limit);
    items = await PollingUnit.find({ _id: { $in: pageIds } })
      .populate('lga', 'name code')
      .populate('ward', 'name code')
      .sort({ code: 1 })
      .lean();
  } else {
    [items, total] = await Promise.all([
      PollingUnit.find(filter).populate('lga', 'name code').populate('ward', 'name code').sort({ code: 1 }).skip(p.skip).limit(p.limit).lean(),
      PollingUnit.countDocuments(filter),
    ]);
    statuses = await pollingUnitStatuses({ event, puIds: items.map((u) => u._id) });
  }

  // Status summary over the full filtered set (not just this page).
  let summaryMap = statuses;
  if (!statusFilter) {
    const allIds = await PollingUnit.find(filter).select('_id').lean();
    summaryMap = await pollingUnitStatuses({ event, puIds: allIds.map((u) => u._id) });
  }
  const summary = { verified: 0, awaiting_verification: 0, no_report: 0, incident: 0 };
  for (const v of Object.values(summaryMap)) summary[v.status] += 1;

  res.json({
    ...pageResult(items.map((u) => ({ ...u, reporting: statuses[String(u._id)] })), total, p),
    summary,
    event: { _id: event._id, name: event.name },
  });
}

export async function exportPollingUnits(req, res) {
  const event = await resolveEvent(req.query.event);
  const filter = await buildPuFilter(req);
  const units = await PollingUnit.find(filter).populate('lga', 'name').populate('ward', 'name code').sort({ code: 1 }).lean();
  const statuses = await pollingUnitStatuses({ event, puIds: units.map((u) => u._id) });
  await audit(req, 'export.polling_units', { entityType: 'PollingUnit', details: { count: units.length, filter: req.query } });
  sendCsv(res, `polling-units-${Date.now()}.csv`, units, [
    { label: 'PU Code', value: 'code' },
    { label: 'Polling Unit', value: 'name' },
    { label: 'Ward', value: (u) => u.ward?.name },
    { label: 'LGA', value: (u) => u.lga?.name },
    { label: 'Reporting Status', value: (u) => statuses[String(u._id)].status },
    { label: 'Reports', value: (u) => statuses[String(u._id)].reports },
    { label: 'Last Report', value: (u) => statuses[String(u._id)].lastReportAt },
    { label: 'Demonstration Record', value: (u) => (u.isDemo ? 'YES' : 'NO') },
  ]);
}

export async function getPollingUnit(req, res) {
  const pu = await PollingUnit.findById(req.params.id).populate('lga', 'name code').populate('ward', 'name code').lean();
  if (!pu) throw notFound('Polling unit not found');
  if (req.user.role !== ROLES.FIELD_OBSERVER) assertInScope(req.user, pu);
  const event = await resolveEvent(req.query.event);
  const [status] = Object.values(await pollingUnitStatuses({ event, puIds: [pu._id] }));
  const canSeeOps = req.user.role !== ROLES.FIELD_OBSERVER;
  const [reports, incidents, agents] = canSeeOps
    ? await Promise.all([
        FieldReport.find({ pollingUnit: pu._id, electionEvent: event._id, isFinal: true })
          .populate('observer', 'fullName agentRef')
          .sort({ submittedAt: -1 })
          .select('reference status submittedAt observer accreditationStatus votingStatus materialsStatus')
          .lean(),
        Incident.find({ pollingUnit: pu._id, electionEvent: event._id }).sort({ createdAt: -1 }).select('reference title status priority category createdAt confirmation').lean(),
        Agent.find({ pollingUnit: pu._id }).select('fullName agentRef status type').lean(),
      ])
    : [[], [], []];
  res.json({ ...pu, reporting: status, reports, incidents, agents });
}

async function resolveWardForPu(wardId) {
  const ward = await Ward.findById(wardId);
  if (!ward) throw badRequest('Selected ward does not exist');
  return ward;
}

function cleanLocation(loc) {
  if (!loc || loc.lat == null || loc.lng == null) return { verified: false };
  return { lat: loc.lat, lng: loc.lng, verified: !!loc.verified };
}

export async function createPollingUnit(req, res) {
  const ward = await resolveWardForPu(req.body.ward);
  const pu = await PollingUnit.create({
    ...req.body,
    lga: ward.lga,
    location: cleanLocation(req.body.location),
    dataSource: 'manual',
  });
  await audit(req, 'polling_unit.created', { entityType: 'PollingUnit', entityId: pu._id, entityRef: pu.code, lga: pu.lga, ward: pu.ward });
  res.status(201).json(pu);
}

export async function updatePollingUnit(req, res) {
  const pu = await PollingUnit.findById(req.params.id);
  if (!pu) throw notFound('Polling unit not found');
  const before = { name: pu.name, code: pu.code, ward: String(pu.ward), location: pu.location };
  if (req.body.ward && String(req.body.ward) !== String(pu.ward)) {
    if (await FieldReport.exists({ pollingUnit: pu._id })) throw conflict('Polling unit has reports and cannot be moved to another ward');
    const ward = await resolveWardForPu(req.body.ward);
    pu.ward = ward._id;
    pu.lga = ward.lga;
  }
  for (const k of ['name', 'code', 'address']) if (req.body[k] !== undefined) pu[k] = req.body[k];
  if (req.body.location) pu.location = cleanLocation(req.body.location);
  await pu.save();
  await audit(req, 'polling_unit.updated', { entityType: 'PollingUnit', entityId: pu._id, entityRef: pu.code, details: { before, changes: req.body }, lga: pu.lga, ward: pu.ward });
  res.json(pu);
}

export async function deletePollingUnit(req, res) {
  const pu = await PollingUnit.findById(req.params.id);
  if (!pu) throw notFound('Polling unit not found');
  if ((await FieldReport.exists({ pollingUnit: pu._id })) || (await Incident.exists({ pollingUnit: pu._id }))) {
    throw conflict('Polling unit has reports or incidents and cannot be deleted');
  }
  await Agent.updateMany({ pollingUnit: pu._id }, { $set: { pollingUnit: null } });
  await pu.deleteOne();
  await audit(req, 'polling_unit.deleted', { entityType: 'PollingUnit', entityId: pu._id, entityRef: pu.code, lga: pu.lga, ward: pu.ward });
  res.json({ ok: true });
}

/** Map data: LGA reference points with coverage, plus polling units that have verified coordinates. */
export async function mapData(req, res) {
  const event = await resolveEvent(req.query.event);
  const scope = scopeFilter(req.user);
  const coverage = await coverageBy({ event, scope, groupBy: 'lga' });
  const lgas = await LGA.find(scope.lga ? { _id: scope.lga } : {}).lean();
  const cov = Object.fromEntries(coverage.map((c) => [String(c._id), c]));
  const located = await PollingUnit.find({ ...scope, 'location.verified': true, 'location.lat': { $ne: null } })
    .select('name code location ward lga')
    .lean();
  const st = await pollingUnitStatuses({ event, puIds: located.map((u) => u._id) });
  res.json({
    event: { _id: event._id, name: event.name },
    lgas: lgas.map((l) => ({ _id: l._id, name: l.name, code: l.code, referencePoint: l.referencePoint, stats: cov[String(l._id)] })),
    pollingUnits: located.map((u) => ({ ...u, reporting: st[String(u._id)] })),
  });
}
