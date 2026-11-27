// Seeds demo data, then verifies that clearDemoData keeps INEC geography and real accounts.
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
process.env.MONGODB_URI = 'memory';
process.env.JWT_SECRET ||= 'x'.repeat(40);
const mem = await MongoMemoryServer.create();
await mongoose.connect(mem.getUri('cleanup'));
const { seedDemoData, clearDemoData } = await import('../src/seeders/seed.js');
const { User, Ward, PollingUnit, FieldReport, Agent } = await import('../src/models/index.js');
await seedDemoData({ log: () => {} });
const real = await User.create({ name: 'Real Admin', email: 'real@example.org', role: 'super_admin', passwordHash: 'x', isDemo: false });
await clearDemoData();
const r = { wards: await Ward.countDocuments(), pus: await PollingUnit.countDocuments(), reports: await FieldReport.countDocuments(), agents: await Agent.countDocuments(), demoUsers: await User.countDocuments({ isDemo: true }), realUser: !!(await User.exists({ _id: real._id })) };
const ok = r.wards === 245 && r.pus === 488 && r.reports === 0 && r.agents === 0 && r.demoUsers === 0 && r.realUser;
console.log(JSON.stringify(r), ok ? 'PASS' : 'FAIL');
await mongoose.disconnect();
await mem.stop();
process.exit(ok ? 0 : 1);
