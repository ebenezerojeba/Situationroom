import crypto from 'node:crypto';
import { PartyMembershipRecord } from '../models/index.js';
import { parseUpload, analyse, commit, TEMPLATES } from '../services/importer.js';
import { audit } from '../services/audit.js';
import { broadcastOps } from '../sockets/index.js';
import { can } from '../config/roles.js';
import { badRequest, forbidden, notFound, paginate, pageResult, escapeRegex } from '../utils/http.js';

const PERMISSION_FOR = {
  lgas: 'geo:import',
  wards: 'geo:import',
  'polling-units': 'geo:import',
  agents: 'geo:import',
  membership: 'membership:import',
};

function checkType(req) {
  const type = req.params.type;
  if (!PERMISSION_FOR[type]) throw badRequest('Unknown import type');
  if (!can(req.user.role, PERMISSION_FOR[type])) throw forbidden();
  return type;
}

/** Previews (dryRun=true) or commits an import. Invalid and duplicate rows are never saved. */
export async function runImport(req, res) {
  const type = checkType(req);
  const rows = await parseUpload(req.file);
  const analysis = await analyse(type, rows);
  const dryRun = req.query.dryRun !== 'false';
  const summary = {
    type,
    file: req.file.originalname,
    total: analysis.total,
    valid: analysis.valid.length,
    invalid: analysis.invalid.length,
    duplicates: analysis.duplicates.length,
  };
  // Membership previews never echo personal data back beyond row numbers and errors.
  const redact = (r) => (type === 'membership' ? { row: r.row, errors: r.errors, reason: r.reason } : r);
  if (dryRun) {
    return res.json({
      dryRun: true,
      summary,
      invalid: analysis.invalid.slice(0, 200).map(redact),
      duplicates: analysis.duplicates.slice(0, 200).map(redact),
      sample: type === 'membership' ? [] : analysis.valid.slice(0, 10),
    });
  }
  const batch = `${type}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const inserted = await commit(type, analysis, { userId: req.user._id, batch });
  await audit(req, `import.${type}`, {
    entityType: type === 'membership' ? 'PartyMembershipRecord' : 'Import',
    entityRef: batch,
    details: { ...summary, inserted },
  });
  broadcastOps('stats:changed', { reason: 'import' });
  res.json({ dryRun: false, summary: { ...summary, inserted }, batch });
}

export async function template(req, res) {
  const type = checkType(req);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${type}-import-template.csv"`);
  res.send('﻿' + TEMPLATES[type].join(',') + '\r\n');
}

const mask = (s, keep = 3) => (s ? `${'•'.repeat(Math.max(0, String(s).length - keep))}${String(s).slice(-keep)}` : null);

/** Restricted: membership records with phone numbers masked. Every access is audited. */
export async function listMembership(req, res) {
  const p = paginate(req.query);
  const filter = {};
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q.trim()), 'i');
    filter.$or = [{ membershipNumber: rx }, { fullName: rx }];
  }
  if (req.query.lga) filter.lga = req.query.lga;
  const [items, total] = await Promise.all([
    PartyMembershipRecord.find(filter).populate('lga', 'name').sort({ membershipNumber: 1 }).skip(p.skip).limit(p.limit).lean(),
    PartyMembershipRecord.countDocuments(filter),
  ]);
  await audit(req, 'membership.viewed', { entityType: 'PartyMembershipRecord', details: { query: req.query.q || null, count: items.length } });
  res.json(pageResult(items.map((m) => ({ ...m, phone: mask(m.phone) })), total, p));
}

export async function revealMembership(req, res) {
  const m = await PartyMembershipRecord.findById(req.params.id).populate('lga', 'name').lean();
  if (!m) throw notFound('Record not found');
  await audit(req, 'membership.contact_revealed', { entityType: 'PartyMembershipRecord', entityId: m._id, entityRef: m.membershipNumber });
  res.json(m);
}
