/**
 * Usage:
 *   npm run seed          Seed demonstration data if none exists (statutory LGAs always ensured)
 *   npm run seed:reset    Remove all demonstration data and reseed it
 *   node src/seeders/run.js --lgas-only   Only ensure the 20 statutory LGAs (production-safe)
 *   node src/seeders/run.js --geography   LGAs + verified INEC wards and polling units (production-safe)
 */
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/index.js';
import { ensureLgas, resetDemoData, seedDemoData } from './seed.js';
import { ensureInecGeography } from './inecGeography.js';
import env from '../config/env.js';

const args = process.argv.slice(2);

async function main() {
  if (env.MONGODB_URI === 'memory') {
    console.error('[seed] MONGODB_URI=memory is seeded automatically on server start; this command needs a persistent database.');
    process.exit(1);
  }
  await connectDatabase();
  if (args.includes('--lgas-only') || args.includes('--geography')) {
    const lgas = await ensureLgas();
    console.log(`[seed] Ensured ${lgas.length} statutory Lagos LGAs.`);
    if (args.includes('--geography')) await ensureInecGeography();
  } else if (!env.DEMO_MODE) {
    console.error('[seed] DEMO_MODE is false. Refusing to seed demonstration data. Use --lgas-only for production.');
    process.exitCode = 1;
  } else if (args.includes('--reset')) {
    const summary = await resetDemoData();
    console.log('[seed] Demonstration data reset complete:', summary);
  } else if (await User.exists({ isDemo: true })) {
    console.log('[seed] Demonstration data already present. Use `npm run seed:reset` to reset it.');
  } else {
    const summary = await seedDemoData();
    console.log('[seed] Demonstration data seeded:', summary);
  }
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[seed] Failed:', err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
