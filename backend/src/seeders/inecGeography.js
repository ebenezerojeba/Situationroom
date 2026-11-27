import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LGA, Ward, PollingUnit, ElectionEvent } from '../models/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const INEC_DATASET = path.resolve(__dirname, '../../data/inec-mock-bvas-lagos-2026-11-28.json');
export const INEC_SOURCE = 'inec-mock-bvas-2026-11-28';
export const INEC_EVENT_NAME = 'INEC Mock Accreditation & Result Upload Exercise (BVAS) — Lagos';

/**
 * Loads the verified INEC mock-BVAS wards and polling units (non-demonstration records)
 * and the corresponding real election event. Idempotent: existing codes are left untouched.
 * Requires the 20 statutory LGAs to exist.
 */
export async function ensureInecGeography({ log = console.log } = {}) {
  if (!fs.existsSync(INEC_DATASET)) {
    log('[inec] dataset not found; skipping INEC geography');
    return { wards: 0, pollingUnits: 0 };
  }
  // Bring ward indexes in line with the schema (drops the former unique lga+name index on existing databases).
  await Ward.syncIndexes();
  const data = JSON.parse(fs.readFileSync(INEC_DATASET, 'utf8'));
  const lgas = await LGA.find().lean();
  const lgaByName = Object.fromEntries(lgas.map((l) => [l.name, l]));

  // Keep INEC LGA codes on the LGA records.
  for (const w of data.wards) {
    const lga = lgaByName[w.lga];
    if (lga && !lga.inecCode) {
      await LGA.updateOne({ _id: lga._id }, { inecCode: w.code.slice(0, 5) });
      lga.inecCode = w.code.slice(0, 5);
    }
  }

  const wardOps = data.wards.map((w) => ({
    updateOne: {
      filter: { code: w.code },
      update: { $setOnInsert: { code: w.code, name: w.name, lga: lgaByName[w.lga]._id, isDemo: false, dataSource: INEC_SOURCE } },
      upsert: true,
    },
  }));
  if (wardOps.length) await Ward.bulkWrite(wardOps, { ordered: false });
  const wards = await Ward.find({ code: { $in: data.wards.map((w) => w.code) } }).select('code lga').lean();
  const wardByCode = Object.fromEntries(wards.map((w) => [w.code, w]));

  const puOps = data.pollingUnits.map((p) => ({
    updateOne: {
      filter: { code: p.code },
      update: {
        $setOnInsert: {
          code: p.code,
          name: p.name,
          ward: wardByCode[p.wardCode]._id,
          lga: wardByCode[p.wardCode].lga,
          location: { verified: false },
          isDemo: false,
          dataSource: INEC_SOURCE,
        },
      },
      upsert: true,
    },
  }));
  if (puOps.length) await PollingUnit.bulkWrite(puOps, { ordered: false });

  // The real exercise this list was published for (no simulated data is ever attached to it).
  const [y, m, d] = data.exercise.date.split('-').map(Number);
  await ElectionEvent.updateOne(
    { name: INEC_EVENT_NAME },
    {
      $setOnInsert: {
        name: INEC_EVENT_NAME,
        type: 'INEC Mock Exercise',
        date: new Date(Date.UTC(y, m - 1, d, 7, 30)), // 08:30 WAT
        status: 'upcoming',
        description: `${data.exercise.name}, ${data.exercise.window}. ${data.counts.pollingUnits} polling units across ${data.counts.wards} wards from the INEC list.`,
        isDemo: false,
      },
    },
    { upsert: true }
  );
  log(`[inec] ${data.counts.wards} INEC wards and ${data.counts.pollingUnits} polling units present`);
  return { wards: data.counts.wards, pollingUnits: data.counts.pollingUnits };
}
