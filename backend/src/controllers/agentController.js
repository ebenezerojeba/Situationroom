import { Agent, LGA, Ward, PollingUnit, FieldReport, User } from '../models/index.js';
import { scopeFilter, assertInScope } from '../middleware/scope.js';
import { resolveEvent, isOid } from '../services/stats.js';
import { audit } from '../services/audit.js';
import { broadcastOps } from '../sockets/index.js';
import { can } from '../config/roles.js';
import { agentReference } from '../utils/references.js';
import { badRequest, forbidden, notFound, paginate, pageResult, escapeRegex, sendCsv } from '../utils/http.js';

/** Removes private contact details unless the role is authorised to see them. */
function redact(agent, user) {
  if (can(user.role, 'agents:contact')) return agent;
  const { phone, email, ...rest } = agent;
  return { ...rest, phone: phone ? `••• ${String(phone).slice(-3)}` : null, email: email ? '(restricted)' : null };
}

/** Validates that LGA → ward → polling unit form a consistent hierarchy. */
async function validateHierarchy({ lga, ward, pollingUnit }) {
  const lgaDoc = await LGA.findById(lga);
  if (!lgaDoc) throw badRequest('Selected LGA does not exist');
  let wardDoc = null;
  if (ward) {
    wardDoc = await Ward.findById(ward);
    if (!wardDoc || String(wardDoc.lga) !== String(lgaDoc._id)) throw badRequest('Ward does not belong to the selected LGA');
  }
  if (pollingUnit) {
    const pu = await PollingUnit.findById(pollingUnit);
    if (!pu || !wardDoc || String(pu.ward) !== String(wardDoc._id)) throw badRequest('Polling unit does not belong to the selected ward');
  }
  return lgaDoc;
}

export async function listAgents(req, res) {
  const event = await resolveEvent(req.query.event);
  const filter = { ...scopeFilter(req.user) };
  const { lga, ward, status, type, q, checkedIn } = req.query;
  // Requests outside the user's scope match nothing (`_id: null`).
  if (lga && isOid(lga)) {
    if (filter.lga && String(filter.lga) !== lga) filter._id = null;
    else filter.lga = lga;
  }
  if (ward && isOid(ward)) {
    if (filter.ward && String(filter.ward) !== ward) filter._id = null;
    else filter.ward = ward;
  }
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (checkedIn === 'true') filter['checkIns.electionEvent'] = event._id;
  if (checkedIn === 'false') filter['checkIns.electionEvent'] = { $ne: event._id };
  if (q) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [{ fullName: rx }, { agentRef: rx }];
  }
  const p = paginate(req.query);
  const [items, total] = await Promise.all([
    Agent.find(filter)
      .populate('lga', 'name code')
      .populate('ward', 'name code')
      .populate('pollingUnit', 'name code')
      .populate('supervisor', 'fullName agentRef')
      .sort({ agentRef: 1 })
      .skip(p.skip)
      .limit(p.limit)
      .lean(),
    Agent.countDocuments(filter),
  ]);
  const counts = await FieldReport.aggregate([
    { $match: { observer: { $in: items.map((a) => a._id) }, electionEvent: event._id, isFinal: true } },
    { $group: { _id: '$observer', n: { $sum: 1 } } },
  ]);
  const rc = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json(
    pageResult(
      items.map((a) => {
        const ci = (a.checkIns || []).find((c) => String(c.electionEvent) === String(event._id));
        const { checkIns, ...rest } = a;
        return redact({ ...rest, checkedInAt: ci?.at || null, reportsSubmitted: rc[String(a._id)] || 0, hasLogin: !!a.user }, req.user);
      }),
      total,
      p
    )
  );
}

export async function getAgent(req, res) {
  const agent = await Agent.findById(req.params.id)
    .populate('lga', 'name code')
    .populate('ward', 'name code')
    .populate('pollingUnit', 'name code')
    .populate('supervisor', 'fullName agentRef')
    .populate('user', 'email status lastLoginAt')
    .lean();
  if (!agent) throw notFound('Agent not found');
  assertInScope(req.user, agent);
  const event = await resolveEvent(req.query.event);
  const reports = await FieldReport.find({ observer: agent._id })
    .populate('pollingUnit', 'name code')
    .populate('electionEvent', 'name')
    .sort({ updatedAt: -1 })
    .select('reference status submittedAt updatedAt pollingUnit electionEvent amendments')
    .lean();
  const ci = (agent.checkIns || []).find((c) => String(c.electionEvent) === String(event._id));
  res.json(redact({ ...agent, checkedInAt: ci?.at || null, reports }, req.user));
}

export async function createAgent(req, res) {
  const body = { ...req.body };
  const lga = await validateHierarchy(body);
  assertInScope(req.user, { lga: lga._id, ward: body.ward });
  body.agentRef = body.agentRef ? body.agentRef.toUpperCase() : await agentReference(lga.code);
  if (await Agent.exists({ agentRef: body.agentRef })) throw badRequest('Agent reference already exists');
  const agent = await Agent.create({ ...body, isDemo: false });
  await audit(req, 'agent.registered', { entityType: 'Agent', entityId: agent._id, entityRef: agent.agentRef, lga: agent.lga, ward: agent.ward });
  broadcastOps('stats:changed', { reason: 'agent' }, { lga: agent.lga, ward: agent.ward });
  res.status(201).json(agent);
}

export async function updateAgent(req, res) {
  const agent = await Agent.findById(req.params.id);
  if (!agent) throw notFound('Agent not found');
  assertInScope(req.user, agent);
  const next = { lga: agent.lga, ward: agent.ward, pollingUnit: agent.pollingUnit, ...req.body };
  const lga = await validateHierarchy(next);
  assertInScope(req.user, { lga: lga._id, ward: next.ward });
  const before = agent.toObject();
  Object.assign(agent, req.body);
  await agent.save();
  const changed = Object.keys(req.body).filter((k) => String(before[k] ?? '') !== String(agent[k] ?? ''));
  await audit(req, 'agent.updated', { entityType: 'Agent', entityId: agent._id, entityRef: agent.agentRef, details: { changed }, lga: agent.lga, ward: agent.ward });
  res.json(agent);
}

export async function setAgentStatus(req, res) {
  const agent = await Agent.findById(req.params.id);
  if (!agent) throw notFound('Agent not found');
  assertInScope(req.user, agent);
  agent.status = req.body.status;
  await agent.save();
  // Keep the linked login in step with the agent record.
  if (agent.user) await User.updateOne({ _id: agent.user }, { status: req.body.status });
  await audit(req, `agent.${req.body.status === 'active' ? 'activated' : 'deactivated'}`, {
    entityType: 'Agent', entityId: agent._id, entityRef: agent.agentRef, lga: agent.lga, ward: agent.ward,
  });
  broadcastOps('stats:changed', { reason: 'agent' }, { lga: agent.lga, ward: agent.ward });
  res.json(agent);
}

export async function exportAgents(req, res) {
  const event = await resolveEvent(req.query.event);
  const agents = await Agent.find(scopeFilter(req.user)).populate('lga', 'name').populate('ward', 'name').populate('pollingUnit', 'code name').sort({ agentRef: 1 }).lean();
  await audit(req, 'export.agents', { entityType: 'Agent', details: { count: agents.length } });
  const showContact = can(req.user.role, 'agents:contact');
  sendCsv(res, `field-agents-${Date.now()}.csv`, agents, [
    { label: 'Agent Ref', value: 'agentRef' },
    { label: 'Full Name', value: 'fullName' },
    { label: 'Type', value: 'type' },
    { label: 'LGA', value: (a) => a.lga?.name },
    { label: 'Ward', value: (a) => a.ward?.name },
    { label: 'PU Code', value: (a) => a.pollingUnit?.code },
    { label: 'Status', value: 'status' },
    { label: 'Checked In', value: (a) => ((a.checkIns || []).some((c) => String(c.electionEvent) === String(event._id)) ? 'YES' : 'NO') },
    ...(showContact ? [{ label: 'Phone', value: 'phone' }] : []),
    { label: 'Demonstration Record', value: (a) => (a.isDemo ? 'YES' : 'NO') },
  ]);
}

/* ------------------------- Field observer self-service ------------------------- */

async function myAgent(user) {
  if (!user.agent) throw forbidden('Your account is not linked to a registered field agent record');
  const agent = await Agent.findById(user.agent).populate('lga', 'name code').populate('ward', 'name code').populate('pollingUnit', 'name code address');
  if (!agent || agent.status !== 'active') throw forbidden('Your field agent record is inactive');
  return agent;
}

export async function observerProfile(req, res) {
  const agent = await myAgent(req.user);
  const event = await resolveEvent(req.query.event);
  const ci = agent.checkIns.find((c) => String(c.electionEvent) === String(event._id));
  const reports = await FieldReport.find({ observer: agent._id })
    .populate('pollingUnit', 'name code')
    .populate('electionEvent', 'name')
    .sort({ updatedAt: -1 })
    .lean();
  const { phone, email, ...safe } = agent.toObject();
  res.json({ agent: { ...safe, checkIns: undefined }, event, checkedInAt: ci?.at || null, reports });
}

export async function observerCheckIn(req, res) {
  const agent = await myAgent(req.user);
  const event = await resolveEvent(req.body?.electionEvent);
  if (event.status === 'closed') throw badRequest('This election event is closed');
  const existing = agent.checkIns.find((c) => String(c.electionEvent) === String(event._id));
  if (existing) return res.json({ checkedInAt: existing.at, alreadyCheckedIn: true });
  const at = new Date();
  agent.checkIns.push({ electionEvent: event._id, at });
  agent.lastActivityAt = at;
  await agent.save();
  await audit(req, 'agent.checked_in', { entityType: 'Agent', entityId: agent._id, entityRef: agent.agentRef, lga: agent.lga._id, ward: agent.ward?._id });
  const payload = { agentRef: agent.agentRef, fullName: agent.fullName, lga: agent.lga.name, at };
  broadcastOps('agent:checkin', payload, { lga: agent.lga._id, ward: agent.ward?._id });
  broadcastOps('stats:changed', { reason: 'checkin' }, { lga: agent.lga._id, ward: agent.ward?._id });
  res.json({ checkedInAt: at, alreadyCheckedIn: false });
}

export { myAgent };
