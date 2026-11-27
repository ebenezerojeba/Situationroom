// Reproduces a database created before ward names became non-unique, then loads INEC geography.
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
process.env.MONGODB_URI = 'memory';
process.env.JWT_SECRET ||= 'x'.repeat(40);
const mem = await MongoMemoryServer.create();
await mongoose.connect(mem.getUri('mig'));
await mongoose.connection.db.collection('wards').createIndex({ lga: 1, name: 1 }, { unique: true, name: 'lga_1_name_1' });
const { ensureLgas } = await import('../src/seeders/seed.js');
const { ensureInecGeography } = await import('../src/seeders/inecGeography.js');
const { Ward, PollingUnit } = await import('../src/models/index.js');
await ensureLgas();
await ensureInecGeography({ log: () => {} });
await ensureInecGeography({ log: () => {} }); // second boot must be a no-op
const idx = (await mongoose.connection.db.collection('wards').indexes()).find((i) => i.name === 'lga_1_name_1');
const ok = (await Ward.countDocuments()) === 245 && (await PollingUnit.countDocuments()) === 488 && !idx?.unique;
console.log(`wards=${await Ward.countDocuments()} pus=${await PollingUnit.countDocuments()} lga_name_unique=${!!idx?.unique} → ${ok ? 'PASS' : 'FAIL'}`);
await mongoose.disconnect();
await mem.stop();
process.exit(ok ? 0 : 1);
