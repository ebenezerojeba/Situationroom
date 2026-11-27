import { User, Agent, LGA, Ward } from '../models/index.js';
import { audit } from '../services/audit.js';
import { ROLES, ROLE_LABELS } from '../config/roles.js';
import { badRequest, conflict, forbidden, notFound, paginate, pageResult, escapeRegex } from '../utils/http.js';

const POP = [
  { path: 'assignedLga', select: 'name code' },
  { path: 'assignedWard', select: 'name code' },
  { path: 'agent', select: 'fullName agentRef' },
];

/** State admins cannot create, modify or elevate super admin accounts. */
function assertCanTouch(actor, targetRole) {
  if (actor.role !== ROLES.SUPER_ADMIN && targetRole === ROLES.SUPER_ADMIN) {
    throw forbidden('Only a Super Admin can manage Super Admin accounts');
  }
}

async function validateAssignment({ role, assignedLga, assignedWard, agent }, existingUserId) {
  const out = { assignedLga: null, assignedWard: null, agent: null };
  if (role === ROLES.LGA_COORDINATOR) {
    if (!assignedLga) throw badRequest('LGA coordinators must be assigned an LGA');
    if (!(await LGA.exists({ _id: assignedLga }))) throw badRequest('Assigned LGA not found');
    out.assignedLga = assignedLga;
  }
  if (role === ROLES.WARD_COORDINATOR) {
    if (!assignedWard) throw badRequest('Ward coordinators must be assigned a ward');
    const ward = await Ward.findById(assignedWard);
    if (!ward) throw badRequest('Assigned ward not found');
    out.assignedWard = ward._id;
    out.assignedLga = ward.lga;
  }
  if (role === ROLES.FIELD_OBSERVER) {
    if (!agent) throw badRequest('Field observer accounts must be linked to a registered field agent');
    const a = await Agent.findById(agent);
    if (!a) throw badRequest('Field agent not found');
    if (a.user && String(a.user) !== String(existingUserId || '')) throw conflict('This field agent already has a login account');
    if (!a.pollingUnit) throw badRequest('The field agent must be assigned a polling unit before a login is created');
    out.agent = a._id;
    out.assignedLga = a.lga;
    out.assignedWard = a.ward;
  }
  return out;
}

export async function listUsers(req, res) {
  const p = paginate(req.query);
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q.trim()), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total, byRole] = await Promise.all([
    User.find(filter).populate(POP).sort({ role: 1, name: 1 }).skip(p.skip).limit(p.limit).lean(),
    User.countDocuments(filter),
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
  ]);
  res.json({
    ...pageResult(items.map((u) => ({ ...u, passwordHash: undefined, roleLabel: ROLE_LABELS[u.role] })), total, p),
    byRole: Object.fromEntries(byRole.map((r) => [r._id, r.n])),
  });
}

export async function createUser(req, res) {
  assertCanTouch(req.user, req.body.role);
  if (await User.exists({ email: req.body.email.toLowerCase() })) throw conflict('A user with this email already exists');
  const assignment = await validateAssignment(req.body);
  const user = new User({ name: req.body.name, email: req.body.email, role: req.body.role, phone: req.body.phone, ...assignment });
  await user.setPassword(req.body.password);
  await user.save();
  if (assignment.agent) await Agent.updateOne({ _id: assignment.agent }, { user: user._id });
  await audit(req, 'user.created', { entityType: 'User', entityId: user._id, entityRef: user.email, details: { role: user.role } });
  res.status(201).json(await User.findById(user._id).populate(POP));
}

export async function updateUser(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');
  assertCanTouch(req.user, user.role);
  if (req.body.role) assertCanTouch(req.user, req.body.role);
  if (String(user._id) === String(req.user._id) && req.body.role && req.body.role !== user.role) {
    throw badRequest('You cannot change your own role');
  }
  const role = req.body.role || user.role;
  const assignment = await validateAssignment(
    {
      role,
      assignedLga: req.body.assignedLga !== undefined ? req.body.assignedLga : user.assignedLga,
      assignedWard: req.body.assignedWard !== undefined ? req.body.assignedWard : user.assignedWard,
      agent: user.agent,
    },
    user._id
  );
  const before = { role: user.role, assignedLga: user.assignedLga, assignedWard: user.assignedWard };
  if (req.body.name) user.name = req.body.name;
  if (req.body.phone !== undefined) user.phone = req.body.phone;
  user.role = role;
  Object.assign(user, assignment);
  await user.save();
  await audit(req, 'user.updated', { entityType: 'User', entityId: user._id, entityRef: user.email, details: { before, after: { role, ...assignment } } });
  res.json(await User.findById(user._id).populate(POP));
}

export async function setUserStatus(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');
  assertCanTouch(req.user, user.role);
  if (String(user._id) === String(req.user._id)) throw badRequest('You cannot deactivate your own account');
  user.status = req.body.status;
  await user.save();
  await audit(req, `user.${req.body.status === 'active' ? 'activated' : 'deactivated'}`, { entityType: 'User', entityId: user._id, entityRef: user.email });
  res.json(user);
}

export async function resetPassword(req, res) {
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User not found');
  assertCanTouch(req.user, user.role);
  await user.setPassword(req.body.password);
  await user.save();
  await audit(req, 'user.password_reset', { entityType: 'User', entityId: user._id, entityRef: user.email });
  res.json({ ok: true });
}
