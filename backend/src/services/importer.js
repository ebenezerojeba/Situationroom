import ExcelJS from 'exceljs';
import { parse } from 'csv-parse/sync';
import { LGA, Ward, PollingUnit, Agent, PartyMembershipRecord } from '../models/index.js';
import { LAGOS_LGAS } from '../seeders/lagosLgas.js';
import { agentReference } from '../utils/references.js';
import { badRequest } from '../utils/http.js';

const MAX_ROWS = 20000;
const norm = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Column aliases → canonical keys. Headers are matched case- and punctuation-insensitively. */
const ALIASES = {
  lga: ['lga', 'lganame', 'localgovernment', 'localgovernmentarea', 'lgacode'],
  name: ['name', 'lganame'],
  code: ['code', 'lgacode'],
  wardName: ['ward', 'wardname'],
  wardCode: ['wardcode', 'wardid', 'warddelimitation'],
  puCode: ['pucode', 'pollingunitcode', 'pollingunitid', 'delimitation', 'pudelimitation'],
  puName: ['puname', 'pollingunitname', 'pollingunit', 'location'],
  address: ['address', 'puaddress', 'description'],
  lat: ['lat', 'latitude'],
  lng: ['lng', 'lon', 'long', 'longitude'],
  verified: ['coordinatesverified', 'verified', 'locationverified'],
  fullName: ['fullname', 'name', 'agentname', 'observername', 'membername'],
  agentRef: ['agentref', 'agentreference', 'agentid', 'observerref', 'reference'],
  phone: ['phone', 'phonenumber', 'mobile', 'telephone'],
  email: ['email', 'emailaddress'],
  type: ['type', 'agenttype', 'role'],
  membershipNumber: ['membershipnumber', 'membershipno', 'memberid', 'membershipid', 'regno'],
  gender: ['gender', 'sex'],
};

function canonicalise(row, keys) {
  const normalized = Object.fromEntries(Object.entries(row).map(([k, v]) => [norm(k), typeof v === 'string' ? v.trim() : v]));
  const out = {};
  for (const key of keys) {
    for (const alias of ALIASES[key] || [key.toLowerCase()]) {
      if (normalized[alias] !== undefined && normalized[alias] !== '') {
        out[key] = normalized[alias];
        break;
      }
    }
  }
  return out;
}

export async function parseUpload(file) {
  if (!file) throw badRequest('No file uploaded');
  const name = file.originalname.toLowerCase();
  let rows;
  if (name.endsWith('.csv')) {
    rows = parse(file.buffer, { columns: true, skip_empty_lines: true, trim: true, bom: true, relax_column_count: true });
  } else if (name.endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer);
    const ws = wb.worksheets[0];
    if (!ws) throw badRequest('Workbook has no worksheets');
    const headers = [];
    rows = [];
    ws.eachRow((row, idx) => {
      const values = row.values.slice(1).map((v) => (v && typeof v === 'object' ? v.text ?? v.result ?? String(v) : v));
      if (idx === 1) values.forEach((v, i) => (headers[i] = String(v ?? '')));
      else rows.push(Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ''])));
    });
  } else throw badRequest('Unsupported file type. Upload a .csv or .xlsx file.');
  if (!rows.length) throw badRequest('The file contains no data rows');
  if (rows.length > MAX_ROWS) throw badRequest(`Too many rows (${rows.length}). Split the file into batches of ${MAX_ROWS}.`);
  return rows;
}

async function lgaLookup() {
  const lgas = await LGA.find().lean();
  const map = new Map();
  for (const l of lgas) {
    map.set(norm(l.name), l);
    map.set(norm(l.code), l);
  }
  return (v) => map.get(norm(v));
}

const isYes = (v) => ['yes', 'y', 'true', '1', 'verified'].includes(String(v || '').toLowerCase());

/**
 * Validates rows for an import type and classifies each as valid, invalid or duplicate.
 * Duplicates are detected both within the file and against existing records.
 */
export async function analyse(type, rawRows) {
  const result = { type, total: rawRows.length, valid: [], invalid: [], duplicates: [] };
  const seen = new Set();
  const findLga = await lgaLookup();

  const push = (rowNo, data, errors, dupKey, existsInDb) => {
    if (errors.length) return result.invalid.push({ row: rowNo, data, errors });
    if (seen.has(dupKey)) return result.duplicates.push({ row: rowNo, data, reason: 'Duplicate within file' });
    seen.add(dupKey);
    if (existsInDb) return result.duplicates.push({ row: rowNo, data, reason: 'Already exists in database' });
    result.valid.push({ row: rowNo, data });
  };

  if (type === 'lgas') {
    const known = new Map(LAGOS_LGAS.map((l) => [norm(l.name), l]));
    for (const [i, raw] of rawRows.entries()) {
      const d = canonicalise(raw, ['name', 'code', 'lat', 'lng']);
      const errors = [];
      if (!d.name) errors.push('LGA name is required');
      else if (!known.has(norm(d.name))) errors.push(`"${d.name}" is not one of the 20 statutory Lagos LGAs`);
      const existing = d.name ? findLga(d.name) : null;
      push(i + 2, d, errors, norm(d.name), !!existing);
    }
    return result;
  }

  if (type === 'wards') {
    const wards = await Ward.find().select('code lga name').lean();
    const codes = new Set(wards.map((w) => norm(w.code)));
    const pairs = new Set(wards.map((w) => `${w.lga}|${norm(w.name)}`));
    for (const [i, raw] of rawRows.entries()) {
      const d = canonicalise(raw, ['lga', 'wardName', 'wardCode']);
      const errors = [];
      const lga = d.lga ? findLga(d.lga) : null;
      if (!d.lga) errors.push('LGA is required');
      else if (!lga) errors.push(`Unknown LGA "${d.lga}"`);
      if (!d.wardName) errors.push('Ward name is required');
      if (!d.wardCode) errors.push('Ward code is required');
      d.lgaId = lga?._id;
      push(i + 2, d, errors, norm(d.wardCode), codes.has(norm(d.wardCode)) || (lga && pairs.has(`${lga._id}|${norm(d.wardName)}`)));
    }
    return result;
  }

  if (type === 'polling-units') {
    const wards = await Ward.find().select('code name lga').lean();
    const wardByCode = new Map(wards.map((w) => [norm(w.code), w]));
    const wardByLgaName = new Map(wards.map((w) => [`${w.lga}|${norm(w.name)}`, w]));
    const existing = new Set((await PollingUnit.find().select('code').lean()).map((p) => norm(p.code)));
    for (const [i, raw] of rawRows.entries()) {
      const d = canonicalise(raw, ['lga', 'wardName', 'wardCode', 'puCode', 'puName', 'address', 'lat', 'lng', 'verified']);
      const errors = [];
      const lga = d.lga ? findLga(d.lga) : null;
      if (d.lga && !lga) errors.push(`Unknown LGA "${d.lga}"`);
      const ward = (d.wardCode && wardByCode.get(norm(d.wardCode))) || (lga && d.wardName && wardByLgaName.get(`${lga._id}|${norm(d.wardName)}`));
      if (!ward) errors.push('Ward not found (provide an existing ward code, or LGA + ward name)');
      if (lga && ward && String(ward.lga) !== String(lga._id)) errors.push('Ward does not belong to the given LGA');
      if (!d.puCode) errors.push('Polling unit code is required');
      if (!d.puName) errors.push('Polling unit name is required');
      const lat = d.lat !== undefined ? Number(d.lat) : null;
      const lng = d.lng !== undefined ? Number(d.lng) : null;
      if ((lat !== null || lng !== null) && (!(lat >= 6.2 && lat <= 6.8) || !(lng >= 2.6 && lng <= 4.4))) {
        errors.push('Coordinates are outside Lagos State bounds');
      }
      d.wardId = ward?._id;
      d.lgaId = ward?.lga;
      d.location = lat !== null && lng !== null ? { lat, lng, verified: isYes(d.verified) } : { verified: false };
      push(i + 2, d, errors, norm(d.puCode), existing.has(norm(d.puCode)));
    }
    return result;
  }

  if (type === 'agents') {
    const pus = await PollingUnit.find().select('code ward lga').lean();
    const puByCode = new Map(pus.map((p) => [norm(p.code), p]));
    const agents = await Agent.find().select('agentRef phone').lean();
    const refs = new Set(agents.map((a) => norm(a.agentRef)));
    const phones = new Set(agents.map((a) => norm(a.phone)).filter(Boolean));
    for (const [i, raw] of rawRows.entries()) {
      const d = canonicalise(raw, ['fullName', 'agentRef', 'lga', 'puCode', 'phone', 'email', 'type']);
      const errors = [];
      if (!d.fullName || d.fullName.length < 3) errors.push('Full name is required');
      const pu = d.puCode ? puByCode.get(norm(d.puCode)) : null;
      if (d.puCode && !pu) errors.push(`Polling unit "${d.puCode}" not found`);
      const lga = d.lga ? findLga(d.lga) : null;
      if (!pu && !lga) errors.push('Provide a valid LGA or polling unit code');
      if (pu && lga && String(pu.lga) !== String(lga._id)) errors.push('Polling unit does not belong to the given LGA');
      if (d.type && !['observer', 'supervisor'].includes(String(d.type).toLowerCase())) errors.push('Type must be observer or supervisor');
      d.type = d.type ? String(d.type).toLowerCase() : 'observer';
      d.puId = pu?._id;
      d.wardId = pu?.ward;
      d.lgaId = pu?.lga || lga?._id;
      d.lgaCode = lga?.code;
      const dup = (d.agentRef && refs.has(norm(d.agentRef))) || (d.phone && phones.has(norm(d.phone)));
      push(i + 2, d, errors, d.agentRef ? norm(d.agentRef) : `${norm(d.fullName)}|${norm(d.phone)}`, dup);
    }
    return result;
  }

  if (type === 'membership') {
    const existing = new Set((await PartyMembershipRecord.find().select('membershipNumber').lean()).map((m) => norm(m.membershipNumber)));
    for (const [i, raw] of rawRows.entries()) {
      const d = canonicalise(raw, ['membershipNumber', 'fullName', 'lga', 'wardName', 'phone', 'gender']);
      const errors = [];
      if (!d.membershipNumber) errors.push('Membership number is required');
      if (!d.fullName) errors.push('Full name is required');
      const lga = d.lga ? findLga(d.lga) : null;
      if (d.lga && !lga) errors.push(`Unknown LGA "${d.lga}"`);
      d.lgaId = lga?._id;
      push(i + 2, d, errors, norm(d.membershipNumber), existing.has(norm(d.membershipNumber)));
    }
    return result;
  }

  throw badRequest('Unknown import type');
}

/** Persists the valid rows of an analysed import. */
export async function commit(type, analysis, { userId, batch }) {
  const rows = analysis.valid.map((v) => v.data);
  if (!rows.length) return 0;
  if (type === 'lgas') {
    let n = 0;
    for (const d of rows) {
      const known = LAGOS_LGAS.find((l) => norm(l.name) === norm(d.name));
      await LGA.create({ name: known.name, code: (d.code || known.code).toUpperCase(), referencePoint: known.referencePoint, dataSource: `import:${batch}` });
      n++;
    }
    return n;
  }
  if (type === 'wards') {
    const docs = await Ward.insertMany(rows.map((d) => ({ name: d.wardName, code: d.wardCode, lga: d.lgaId, dataSource: `import:${batch}` })), { ordered: false });
    return docs.length;
  }
  if (type === 'polling-units') {
    const docs = await PollingUnit.insertMany(
      rows.map((d) => ({ name: d.puName, code: d.puCode, ward: d.wardId, lga: d.lgaId, address: d.address, location: d.location, dataSource: `import:${batch}` })),
      { ordered: false }
    );
    return docs.length;
  }
  if (type === 'agents') {
    const lgaCodes = new Map((await LGA.find().select('code').lean()).map((l) => [String(l._id), l.code]));
    const docs = [];
    for (const d of rows) {
      docs.push({
        fullName: d.fullName,
        agentRef: d.agentRef ? d.agentRef.toUpperCase() : await agentReference(lgaCodes.get(String(d.lgaId))),
        type: d.type,
        lga: d.lgaId,
        ward: d.wardId,
        pollingUnit: d.puId,
        phone: d.phone,
        email: d.email,
      });
    }
    const inserted = await Agent.insertMany(docs, { ordered: false });
    return inserted.length;
  }
  if (type === 'membership') {
    const docs = await PartyMembershipRecord.insertMany(
      rows.map((d) => ({ membershipNumber: d.membershipNumber, fullName: d.fullName, lga: d.lgaId, wardName: d.wardName, phone: d.phone, gender: d.gender, importBatch: batch, importedBy: userId })),
      { ordered: false }
    );
    return docs.length;
  }
  return 0;
}

export const TEMPLATES = {
  lgas: ['LGA Name', 'LGA Code'],
  wards: ['LGA', 'Ward Name', 'Ward Code'],
  'polling-units': ['LGA', 'Ward Code', 'PU Code', 'PU Name', 'Address', 'Latitude', 'Longitude', 'Coordinates Verified'],
  agents: ['Full Name', 'Agent Ref', 'LGA', 'PU Code', 'Phone', 'Email', 'Type'],
  membership: ['Membership Number', 'Full Name', 'LGA', 'Ward Name', 'Phone', 'Gender'],
};
