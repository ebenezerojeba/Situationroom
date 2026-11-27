import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { can } from '../config/roles.js';
import { User } from '../models/index.js';
import { unauthorized, forbidden } from '../utils/http.js';

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

export async function userFromToken(token) {
  const payload = jwt.verify(token, env.JWT_SECRET);
  const user = await User.findById(payload.sub).lean();
  if (!user || user.status !== 'active') return null;
  return user;
}

/** Requires a valid bearer token belonging to an active user. */
export async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw unauthorized();
    let user;
    try {
      user = await userFromToken(token);
    } catch {
      throw unauthorized('Session expired or invalid. Please sign in again.');
    }
    if (!user) throw unauthorized('Account is inactive or no longer exists');
    req.user = user;
    // Best-effort activity stamp; not awaited to keep requests fast.
    User.updateOne({ _id: user._id }, { $set: { lastActivityAt: new Date() } }).catch(() => {});
    next();
  } catch (err) {
    next(err);
  }
}

/** Requires the user's role to hold at least one of the given permissions. */
export const requirePermission = (...permissions) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!permissions.some((p) => can(req.user.role, p))) return next(forbidden());
  next();
};
