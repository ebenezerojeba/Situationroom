import { Incident, PollingUnit, User } from '../models/index.js';
import { scopeFilter, assertInScope } from '../middleware/scope.js';
import { resolveEvent, isOid, singlePuStatus } from '../services/stats.js';
import { audit } from '../services/audit.js';
import { notifyUsers, notifyRoles } from '../services/notify.js';
import { broadcastOps } from '../sockets/index.js';
import { myAgent } from './agentController.js';
import { ROLES, can } from '../config/roles.js';
import { INCIDENT_CATEGORY_LABELS, INCIDENT_STATUSES, INCIDENT_PRIORITIES, INCIDENT_CATEGORIES } from '../config/constants.js';
import { incidentReference } from '../utils/references.js';
import { badRequest, forbidden, notFound, paginate, pageResult, escapeRegex, sendCsv } from '../utils/http.js';

const POPULATE = [
  { path: 'pollingUnit', select: 'name code' },
  { path: 'ward', select: 'name code' },
  { path: 'lga', select: 'name code' },
  { path: 'reportedBy', select: 'name role' },
  { path: 'assignedSupervisor', select: 'name role' },
  { path: 'electionEvent', select: 'name' },
];

const SUPERVISOR_ROLES = [ROLES.LGA_COORDINATOR, ROLES.WARD_COORDINATOR, ROLES.STATE_ADMIN];

/** Users eligible to supervise an incident at a given polling unit. */
async function eligibleSupervisors(pu) {
  return User.find({
    status: 'active',
    $or: [
      { role: ROLES.STATE_ADMIN },
      { role: ROLES.LGA_COORDINATOR, assignedLga: pu.lga },
      { role: ROLES.WARD_COORDINATOR, assignedWard: pu.ward },
    ],
  })
    .select('name role assignedLga assignedWard')
    .sort({ role: 1, name: 1 })
    .lean();
}

function incidentReadFilter(user) {
  if (user.role === ROLES.FIELD_OBSERVER) return { reportedBy: user._id };
  return scopeFilter(user);
}

async function loadIncident(req) {
  if (!isOid(req.params.id)) throw badRequest('Invalid incident id');
  const inc = await Incident.findById(req.params.id);
  if (!inc) throw notFound('Incident not found');
  if (req.user.role === ROLES.FIELD_OBSERVER) {
    if (String(inc.reportedBy) !== String(req.user._id)) throw forbidden('You can only view incidents you reported');
  } else assertInScope(req.user, inc);
  return inc;
}

/** Coordinators may only manage incidents in scope; assigned supervisors may always update their own. */
function assertCanManage(user, inc) {
  if (String(inc.assignedSupervisor) === String(user._id)) return;
  if (!can(user.role, 'incidents:manage')) throw forbidden();
  assertInScope(user, inc);
}

async function broadcastIncident(event, inc, activityText) {
  const populated = await Incident.findById(inc._id).populate(POPULATE).lean();
  const area = { lga: inc.lga, ward: inc.ward };
  broadcastOps(event, populated, area);
  const puStatus = await singlePuStatus({ _id: inc.electionEvent }, inc.pollingUnit);
  broadcastOps('pu:status', { pollingUnit: inc.pollingUnit, ...puStatus }, area);
  broadcastOps('stats:changed', { reason: 'incident' }, area);
  if (activityText) broadcastOps('activity', { type: event, at: new Date(), text: activityText, link: `/incidents/${inc._id}` }, area);
  return populated;
}

export async function listIncidents(req, res) {
  const event = await resolveEvent(req.query.event);
  const filter = { electionEvent: event._id, ...incidentReadFilter(req.user) };
  const { lga, ward, status, priority, category, q, assignedToMe, from, to } = req.query;
  if (lga && isOid(lga)) {
    if (filter.lga && String(filter.lga) !== lga) filter._id = null;
    else filter.lga = lga;
  }
  if (ward && isOid(ward)) {
    if (filter.ward && String(filter.ward) !== ward) filter._id = null;
    else filter.ward = ward;
  }
  if (status === 'open_all') filter.status = { $in: ['open', 'under_review', 'assigned'] };
  else if (INCIDENT_STATUSES.includes(status)) filter.status = status;
  if (INCIDENT_PRIORITIES.includes(priority)) filter.priority = priority;
  if (INCIDENT_CATEGORIES.includes(category)) filter.category = category;
  if (assignedToMe === 'true') filter.assignedSupervisor = req.user._id;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [{ reference: rx }, { title: rx }];
  }
  const p = paginate(req.query);
  const [items, total] = await Promise.all([
    Incident.find(filter).populate(POPULATE).select('-history').sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    Incident.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, p));
}

export async function getIncident(req, res) {
  const inc = await loadIncident(req);
  const populated = await Incident.findById(inc._id).populate(POPULATE).populate('history.by', 'name role').lean();
  res.json(populated);
}

export async function supervisorsForPu(req, res) {
  const pu = await PollingUnit.findById(req.query.pollingUnit);
  if (!pu) throw notFound('Polling unit not found');
  assertInScope(req.user, pu);
  res.json(await eligibleSupervisors(pu));
}

export async function createIncident(req, res) {
  const event = await resolveEvent(req.body.electionEvent);
  const pu = await PollingUnit.findById(req.body.pollingUnit);
  if (!pu) throw badRequest('Polling unit not found');
  if (req.user.role === ROLES.FIELD_OBSERVER) {
    const agent = await myAgent(req.user);
    if (String(agent.pollingUnit?._id) !== String(pu._id)) throw forbidden('You can only document incidents at your assigned polling unit');
    if (req.body.assignedSupervisor) throw forbidden('Field observers cannot assign supervisors');
  } else assertInScope(req.user, pu);

  let supervisor = null;
  if (req.body.assignedSupervisor) {
    if (!can(req.user.role, 'incidents:assign')) throw forbidden('You are not authorised to assign supervisors');
    const eligible = await eligibleSupervisors(pu);
    supervisor = eligible.find((s) => String(s._id) === String(req.body.assignedSupervisor));
    if (!supervisor) throw badRequest('Selected supervisor is not authorised for this polling unit');
  }

  const inc = await Incident.create({
    reference: await incidentReference(),
    electionEvent: event._id,
    pollingUnit: pu._id,
    ward: pu.ward,
    lga: pu.lga,
    category: req.body.category,
    title: req.body.title,
    description: req.body.description,
    priority: req.body.priority,
    reportedBy: req.user._id,
    assignedSupervisor: supervisor?._id || null,
    status: supervisor ? 'assigned' : 'open',
    history: [
      { by: req.user._id, byName: req.user.name, action: 'created', to: 'open', note: 'Incident documented' },
      ...(supervisor ? [{ by: req.user._id, byName: req.user.name, action: 'assigned', from: 'open', to: 'assigned', note: `Assigned to ${supervisor.name}` }] : []),
    ],
  });
  await audit(req, 'incident.created', { entityType: 'Incident', entityId: inc._id, entityRef: inc.reference, details: { category: inc.category, priority: inc.priority }, lga: inc.lga, ward: inc.ward });
  const populated = await broadcastIncident('incident:new', inc, `${inc.reference} documented: ${INCIDENT_CATEGORY_LABELS[inc.category]} at ${pu.code}`);
  if (supervisor) {
    await notifyUsers([supervisor._id], {
      type: 'incident.assigned',
      title: `Incident ${inc.reference} assigned to you`,
      message: `${inc.title} — ${pu.name} (${pu.code}). Priority: ${inc.priority}.`,
      link: `/incidents/${inc._id}`,
    });
  }
  if (['high', 'critical'].includes(inc.priority)) {
    await notifyRoles([ROLES.STATE_ADMIN, ROLES.SUPER_ADMIN], {
      type: 'incident.high_priority',
      title: `${inc.priority.toUpperCase()} priority incident ${inc.reference}`,
      message: `${inc.title} — ${pu.code}`,
      link: `/incidents/${inc._id}`,
    }, { excludeUserId: req.user._id });
  }
  res.status(201).json(populated);
}


export async function assignIncident(req, res) {
  const inc = await loadIncident(req);
  if (!can(req.user.role, 'incidents:assign')) throw forbidden();
  const pu = await PollingUnit.findById(inc.pollingUnit);
  const eligible = await eligibleSupervisors(pu);
  const supervisor = eligible.find((s) => String(s._id) === String(req.body.assignedSupervisor));
  if (!supervisor) throw badRequest('Selected supervisor is not authorised for this polling unit');
  if (['resolved', 'closed'].includes(inc.status)) throw badRequest('Resolved or closed incidents cannot be reassigned');
  const from = inc.status;
  inc.assignedSupervisor = supervisor._id;
  inc.status = 'assigned';
  inc.history.push({ by: req.user._id, byName: req.user.name, action: 'assigned', from, to: 'assigned', note: req.body.note || `Assigned to ${supervisor.name}` });
  await inc.save();
  await audit(req, 'incident.assigned', { entityType: 'Incident', entityId: inc._id, entityRef: inc.reference, details: { supervisor: supervisor.name }, lga: inc.lga, ward: inc.ward });
  await notifyUsers([supervisor._id], {
    type: 'incident.assigned',
    title: `Incident ${inc.reference} assigned to you`,
    message: `${inc.title} — ${pu.name} (${pu.code}). Priority: ${inc.priority}.`,
    link: `/incidents/${inc._id}`,
  });
  res.json(await broadcastIncident('incident:updated', inc, `${inc.reference} assigned to ${supervisor.name}`));
}

export async function updateIncidentStatus(req, res) {
  const inc = await loadIncident(req);
  assertCanManage(req.user, inc);
  const { status, note, resolutionNotes } = req.body;
  if (status === inc.status) throw badRequest(`Incident is already ${status.replace('_', ' ')}`);
  if (status === 'resolved' && !resolutionNotes?.trim()) throw badRequest('Resolution notes are required to resolve an incident');
  if (status === 'closed' && !['resolved'].includes(inc.status) && !resolutionNotes?.trim()) {
    throw badRequest('Provide resolution notes when closing an unresolved incident');
  }
  if (status === 'assigned' && !inc.assignedSupervisor) throw badRequest('Assign a supervisor first');
  const from = inc.status;
  inc.status = status;
  if (resolutionNotes) inc.resolutionNotes = resolutionNotes;
  if (['resolved', 'closed'].includes(status) && !inc.resolvedAt) inc.resolvedAt = new Date();
  if (['open', 'under_review', 'assigned'].includes(status)) inc.resolvedAt = null;
  inc.history.push({ by: req.user._id, byName: req.user.name, action: 'status_changed', from, to: status, note: note || resolutionNotes });
  await inc.save();
  await audit(req, 'incident.status_changed', { entityType: 'Incident', entityId: inc._id, entityRef: inc.reference, details: { from, to: status }, lga: inc.lga, ward: inc.ward });
  const recipients = [inc.reportedBy, inc.assignedSupervisor].filter((id) => id && String(id) !== String(req.user._id));
  await notifyUsers(recipients, {
    type: 'incident.updated',
    title: `Incident ${inc.reference}: ${status.replace('_', ' ')}`,
    message: note || resolutionNotes || `Status changed from ${from.replace('_', ' ')}`,
    link: `/incidents/${inc._id}`,
  });
  res.json(await broadcastIncident('incident:updated', inc, `${inc.reference} moved to ${status.replace('_', ' ')} by ${req.user.name}`));
}

export async function addIncidentNote(req, res) {
  const inc = await loadIncident(req);
  assertCanManage(req.user, inc);
  const { note, confirmation, priority } = req.body;
  if ((confirmation || priority) && !can(req.user.role, 'incidents:assign') && String(inc.assignedSupervisor) !== String(req.user._id)) {
    throw forbidden('Only administrators or the assigned supervisor can change confirmation or priority');
  }
  const details = {};
  if (confirmation && confirmation !== inc.confirmation) {
    inc.history.push({ by: req.user._id, byName: req.user.name, action: 'confirmation_changed', from: inc.confirmation, to: confirmation, note });
    details.confirmation = { from: inc.confirmation, to: confirmation };
    inc.confirmation = confirmation;
  }
  if (priority && priority !== inc.priority) {
    inc.history.push({ by: req.user._id, byName: req.user.name, action: 'priority_changed', from: inc.priority, to: priority, note });
    details.priority = { from: inc.priority, to: priority };
    inc.priority = priority;
  }
  if (!details.confirmation && !details.priority) inc.history.push({ by: req.user._id, byName: req.user.name, action: 'note', note });
  await inc.save();
  await audit(req, 'incident.note_added', { entityType: 'Incident', entityId: inc._id, entityRef: inc.reference, details, lga: inc.lga, ward: inc.ward });
  res.json(await broadcastIncident('incident:updated', inc));
}

export async function exportIncidents(req, res) {
  const event = await resolveEvent(req.query.event);
  const rows = await Incident.find({ electionEvent: event._id, ...scopeFilter(req.user) }).populate(POPULATE).sort({ createdAt: -1 }).lean();
  await audit(req, 'export.incidents', { entityType: 'Incident', details: { count: rows.length } });
  sendCsv(res, `incidents-${Date.now()}.csv`, rows, [
    { label: 'Reference', value: 'reference' },
    { label: 'Title', value: 'title' },
    { label: 'Category', value: (r) => INCIDENT_CATEGORY_LABELS[r.category] },
    { label: 'Priority', value: 'priority' },
    { label: 'Status', value: 'status' },
    { label: 'Confirmation', value: 'confirmation' },
    { label: 'LGA', value: (r) => r.lga?.name },
    { label: 'Ward', value: (r) => r.ward?.name },
    { label: 'PU Code', value: (r) => r.pollingUnit?.code },
    { label: 'Reported By', value: (r) => r.reportedBy?.name },
    { label: 'Assigned Supervisor', value: (r) => r.assignedSupervisor?.name },
    { label: 'Date Reported', value: 'createdAt' },
    { label: 'Date Resolved', value: 'resolvedAt' },
    { label: 'Resolution Notes', value: 'resolutionNotes' },
    { label: 'Demonstration Record', value: (r) => (r.isDemo ? 'YES' : 'NO') },
  ]);
}

export { SUPERVISOR_ROLES };
