import http from 'node:http';
import env from './config/env.js';
import { connectDatabase, disconnectDatabase, isMemoryDb } from './config/db.js';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { ensureLgas, seedDemoData, clearDemoData } from './seeders/seed.js';
import { ensureInecGeography } from './seeders/inecGeography.js';
import { User, AuditLog } from './models/index.js';

/** Creates the first Super Admin from ADMIN_EMAIL / ADMIN_PASSWORD. Never modifies an existing account. */
async function ensureBootstrapAdmin() {
  if (!env.ADMIN_EMAIL) return;
  const email = env.ADMIN_EMAIL.toLowerCase();
  if (await User.exists({ email })) return;
  const admin = new User({ name: env.ADMIN_NAME || 'Situation Room Administrator', email, role: 'super_admin', status: 'active', isDemo: false });
  await admin.setPassword(env.ADMIN_PASSWORD);
  await admin.save();
  await AuditLog.create({ actorName: 'System', actorRole: 'system', action: 'user.bootstrap_admin_created', entityType: 'User', entityId: String(admin._id), entityRef: email });
  console.log(`[auth] Bootstrap Super Admin created: ${email}`);
}

async function start() {
  await connectDatabase();
  await ensureLgas();
  // Verified INEC wards and polling units (idempotent; never overwrites existing records).
  await ensureInecGeography();
  await ensureBootstrapAdmin();
  // Production mode never carries simulated records: remove any left over from a demo period.
  // INEC geography and all real (non-demo) records are preserved.
  if (!env.DEMO_MODE && (await User.exists({ isDemo: true }))) {
    await clearDemoData();
    console.log('[seed] DEMO_MODE=false: demonstration records removed (real records preserved)');
  }
  // Seed demonstration data on first boot for in-memory databases, or when explicitly requested.
  if ((isMemoryDb() || env.SEED_DEMO_ON_START) && env.DEMO_MODE && !(await User.exists({ isDemo: true }))) {
    const summary = await seedDemoData();
    console.log('[seed] Demonstration data seeded on start:', summary);
  }

  const app = createApp();
  const server = http.createServer(app);
  initSockets(server);
  server.listen(env.PORT, () => {
    console.log(`[api] APC Lagos Situation Room API listening on port ${env.PORT} (${env.NODE_ENV}${env.DEMO_MODE ? ', DEMO MODE' : ''})`);
  });

  const shutdown = async (signal) => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close();
    await disconnectDatabase().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('[api] Failed to start:', err);
  process.exit(1);
});
