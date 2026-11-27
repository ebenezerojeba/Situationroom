import { Notification, User } from '../models/index.js';
import { emitToUser } from '../sockets/index.js';

/** Creates a notification for each user and pushes it in real time. */
export async function notifyUsers(userIds, { type, title, message, link }) {
  const unique = [...new Set(userIds.map(String))];
  if (!unique.length) return [];
  const docs = await Notification.insertMany(unique.map((user) => ({ user, type, title, message, link })));
  for (const n of docs) emitToUser(n.user, 'notification:new', n.toJSON());
  return docs;
}

/** Notifies all active users holding any of the given roles (optionally limited to an LGA for coordinators). */
export async function notifyRoles(roles, payload, { excludeUserId } = {}) {
  const users = await User.find({ role: { $in: roles }, status: 'active' }).select('_id').lean();
  const ids = users.map((u) => u._id).filter((id) => String(id) !== String(excludeUserId || ''));
  return notifyUsers(ids, payload);
}
