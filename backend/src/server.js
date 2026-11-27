import http from 'node:http';
import env from './config/env.js';
import { connectDatabase, disconnectDatabase, isMemoryDb } from './config/db.js';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { ensureLgas, seedDemoData } from './seeders/seed.js';
import { User } from './models/index.js';

async function start() {
  await connectDatabase();
  await ensureLgas();
  // In-memory development databases start empty: seed them automatically.
  if (isMemoryDb() && env.DEMO_MODE && !(await User.exists({ isDemo: true }))) {
    const summary = await seedDemoData();
    console.log('[seed] In-memory demonstration data seeded:', summary);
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
