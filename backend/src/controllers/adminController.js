import env from '../config/env.js';
import { resetDemoData } from '../seeders/seed.js';
import { getIO } from '../sockets/index.js';
import { audit } from '../services/audit.js';
import { badRequest } from '../utils/http.js';

let resetting = false;

/** Resets demonstration data. Only available when DEMO_MODE=true. Signs every session out. */
export async function resetDemo(req, res) {
  if (!env.DEMO_MODE) throw badRequest('Demonstration reset is disabled (DEMO_MODE=false)');
  if (resetting) throw badRequest('A reset is already in progress');
  resetting = true;
  try {
    const actor = { name: req.user.name, role: req.user.role };
    const summary = await resetDemoData({ log: () => {} });
    // The acting user was a demo account and has been recreated; record against the system.
    await audit({ user: { name: actor.name, role: actor.role }, ip: req.ip }, 'system.demo_reset', { entityType: 'System', entityRef: 'Demonstration dataset', details: summary });
    getIO()?.emit('system:reset', { at: new Date().toISOString() });
    res.json({ ok: true, summary });
  } finally {
    resetting = false;
  }
}
