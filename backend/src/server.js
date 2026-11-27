import http from 'node:http';
import env from './config/env.js';
import { connectDatabase, disconnectDatabase, isMemoryDb } from './config/db.js';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { ensureLgas, seedDemoData } from './seeders/seed.js';
import { ensureInecGeography } from './seeders/inecGeography.js';
import { User } from './models/index.js';

async function start() {
  await connectDatabase();
  await ensureLgas();
  // Verified INEC wards and polling units (idempotent; never overwrites existing records).
  await ensureInecGeography();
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
