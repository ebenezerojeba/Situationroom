/**
 * Creates a Super Admin account. Never modifies an existing account.
 *
 *   ADMIN_EMAIL=you@example.org ADMIN_PASSWORD='...' ADMIN_NAME='Your Name' npm run create-admin
 *
 * Set DNS_SERVERS=8.8.8.8,1.1.1.1 if your machine cannot resolve the Atlas SRV record.
 */
import dns from 'node:dns';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User, AuditLog } from '../models/index.js';
import env from '../config/env.js';

if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(','));

async function main() {
  const email = (env.ADMIN_EMAIL || '').toLowerCase();
  const password = env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters).');
  await connectDatabase();
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    console.log(`[admin] ${email} already exists (role: ${existing.role}). No changes made.`);
  } else {
    const user = new User({ name: env.ADMIN_NAME || 'Situation Room Administrator', email, role: 'super_admin', status: 'active', isDemo: false });
    await user.setPassword(password);
    await user.save();
    await AuditLog.create({ actorName: 'System (CLI)', actorRole: 'system', action: 'user.bootstrap_admin_created', entityType: 'User', entityId: String(user._id), entityRef: email });
    console.log(`[admin] Super Admin created: ${email}`);
  }
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[admin] Failed:', err.message);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
