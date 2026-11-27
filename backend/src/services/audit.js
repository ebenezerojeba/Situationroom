import { AuditLog } from '../models/index.js';

/** Records an audit entry. Never throws: audit failure must not break the user action, but is logged. */
export async function audit(req, action, { entityType, entityId, entityRef, details, lga, ward } = {}) {
  try {
    const user = req?.user;
    await AuditLog.create({
      actor: user?._id,
      actorName: user?.name,
      actorRole: user?.role,
      action,
      entityType,
      entityId: entityId ? String(entityId) : undefined,
      entityRef,
      details,
      lga: lga?._id || lga || undefined,
      ward: ward?._id || ward || undefined,
      ip: req?.ip,
    });
  } catch (err) {
    console.error('[audit] failed to record', action, err.message);
  }
}
