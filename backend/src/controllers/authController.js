import { User, Agent } from '../models/index.js';
import { signToken } from '../middleware/auth.js';
import { permissionsFor, ROLE_LABELS } from '../config/roles.js';
import { audit } from '../services/audit.js';
import { badRequest, unauthorized } from '../utils/http.js';
import env from '../config/env.js';
import { DEMO_PASSWORD, DEMO_ACCOUNTS } from '../seeders/demoAccounts.js';

async function profile(userId) {
  const user = await User.findById(userId)
    .populate('assignedLga', 'name code')
    .populate('assignedWard', 'name code')
    .populate({ path: 'agent', select: 'fullName agentRef pollingUnit ward lga', populate: { path: 'pollingUnit', select: 'name code' } })
    .lean();
  delete user.passwordHash;
  return { ...user, roleLabel: ROLE_LABELS[user.role], permissions: permissionsFor(user.role) };
}

export async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  // Same response for unknown email and wrong password to avoid account enumeration.
  if (!user || !(await user.verifyPassword(password))) {
    await audit({ ip: req.ip }, 'auth.login_failed', { entityType: 'User', details: { email } });
    throw unauthorized('Invalid email or password');
  }
  if (user.status !== 'active') throw unauthorized('This account has been deactivated. Contact the State Admin.');
  user.lastLoginAt = new Date();
  await user.save();
  req.user = user;
  await audit(req, 'auth.login', { entityType: 'User', entityId: user._id, entityRef: user.email });
  res.json({ token: signToken(user), user: await profile(user._id) });
}

export async function me(req, res) {
  res.json({ user: await profile(req.user._id) });
}

export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.verifyPassword(req.body.currentPassword))) throw badRequest('Current password is incorrect');
  await user.setPassword(req.body.newPassword);
  await user.save();
  await audit(req, 'auth.password_changed', { entityType: 'User', entityId: user._id });
  res.json({ ok: true });
}

/** Demo-only: lists the seeded demonstration accounts so presenters can switch roles quickly. */
export async function demoAccounts(_req, res) {
  if (!env.DEMO_MODE) return res.json({ enabled: false, accounts: [] });
  const emails = DEMO_ACCOUNTS.map((a) => a.email);
  const users = await User.find({ email: { $in: emails }, isDemo: true, status: 'active' }).select('email role name').lean();
  const agentCount = await Agent.countDocuments({ isDemo: true });
  res.json({
    enabled: true,
    password: DEMO_PASSWORD,
    agentCount,
    accounts: DEMO_ACCOUNTS.filter((a) => users.some((u) => u.email === a.email)).map((a) => ({
      email: a.email,
      role: a.role,
      roleLabel: ROLE_LABELS[a.role],
      name: users.find((u) => u.email === a.email).name,
      description: a.description,
    })),
  });
}
