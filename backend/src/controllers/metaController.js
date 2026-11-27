import mongoose from 'mongoose';
import { ElectionEvent, Setting, Notification } from '../models/index.js';
import { ROLE_LABELS, ROLE_LIST } from '../config/roles.js';
import {
  REPORT_STATUS_LABELS, INCIDENT_CATEGORY_LABELS, INCIDENT_STATUSES, INCIDENT_PRIORITIES,
  COMMENCEMENT_STATUSES, MATERIAL_STATUSES,
} from '../config/constants.js';
import { resolveEvent } from '../services/stats.js';
import { audit } from '../services/audit.js';
import { broadcastOps } from '../sockets/index.js';
import env from '../config/env.js';
import { isMemoryDb } from '../config/db.js';
import { notFound, paginate, pageResult } from '../utils/http.js';

export const SETTING_DEFAULTS = {
  situationRoomTitle: 'APC Lagos Election Operations and Situation Room',
  notifyOnNewReport: true,
  requireVerificationChecklist: true,
  operationalNotice: '',
};

export async function getSettingsMap() {
  const rows = await Setting.find().lean();
  const map = { ...SETTING_DEFAULTS };
  for (const r of rows) map[r.key] = r.value;
  return map;
}

export async function health(_req, res) {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    time: new Date().toISOString(),
  });
}

export async function meta(_req, res) {
  const [events, settings] = await Promise.all([ElectionEvent.find().sort({ date: -1 }).lean(), getSettingsMap()]);
  let activeEvent = null;
  try {
    activeEvent = await resolveEvent();
  } catch {
    /* no event configured yet */
  }
  res.json({
    demoMode: env.DEMO_MODE,
    inMemoryDatabase: isMemoryDb(),
    roles: ROLE_LIST.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
    reportStatuses: REPORT_STATUS_LABELS,
    incidentCategories: INCIDENT_CATEGORY_LABELS,
    incidentStatuses: INCIDENT_STATUSES,
    incidentPriorities: INCIDENT_PRIORITIES,
    commencementStatuses: COMMENCEMENT_STATUSES,
    materialStatuses: MATERIAL_STATUSES,
    events,
    activeEventId: activeEvent?._id || null,
    settings,
  });
}

export async function createEvent(req, res) {
  const ev = await ElectionEvent.create({ ...req.body, isDemo: false });
  await audit(req, 'event.created', { entityType: 'ElectionEvent', entityId: ev._id, entityRef: ev.name });
  res.status(201).json(ev);
}

export async function updateEvent(req, res) {
  const ev = await ElectionEvent.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true });
  if (!ev) throw notFound('Election event not found');
  await audit(req, 'event.updated', { entityType: 'ElectionEvent', entityId: ev._id, entityRef: ev.name, details: req.body });
  res.json(ev);
}

export async function getSettings(_req, res) {
  res.json(await getSettingsMap());
}

export async function updateSettings(req, res) {
  const entries = Object.entries(req.body).filter(([, v]) => v !== undefined);
  for (const [key, value] of entries) {
    if (key === 'activeElectionEvent' && value) {
      const ev = await ElectionEvent.findById(value);
      if (!ev) throw notFound('Election event not found');
      await ElectionEvent.updateMany({}, { $set: { isDefault: false } });
      ev.isDefault = true;
      await ev.save();
    }
    await Setting.findOneAndUpdate({ key }, { value, updatedBy: req.user._id }, { upsert: true });
  }
  await audit(req, 'settings.updated', { entityType: 'Setting', details: req.body });
  broadcastOps('settings:changed', {});
  res.json(await getSettingsMap());
}

export async function listNotifications(req, res) {
  const p = paginate(req.query);
  const filter = { user: req.user._id, ...(req.query.unread === 'true' ? { read: false } : {}) };
  const [items, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ ...pageResult(items, total, p), unread });
}

export async function markNotificationRead(req, res) {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { returnDocument: 'after' });
  if (!n) throw notFound('Notification not found');
  res.json(n);
}

export async function markAllNotificationsRead(req, res) {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ ok: true });
}
