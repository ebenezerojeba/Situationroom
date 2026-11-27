/**
 * Converts the INEC "Mock Accreditation & Result Upload Exercise (BVAS)" polling-unit list
 * (Excel) into the clean JSON dataset loaded by the platform.
 *
 *   node src/seeders/convertInecMock.js "data/source/MOCK WITH BVAS_112158.xlsx"
 *
 * Rules (no record is invented or guessed):
 *  - The LGA is taken from the INEC delimitation code (24-LL-WW-PPP) and must agree with the
 *    LGA column (allowing known spelling variants); otherwise the row is excluded.
 *  - Malformed delimitation codes are excluded.
 *  - Wards are keyed by their INEC ward code (24-LL-WW). Where the source spells one ward
 *    several ways, the most frequent spelling is used and every variant is reported.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { LAGOS_LGAS } from './lagosLgas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../../data');
const OUT_JSON = path.join(OUT_DIR, 'inec-mock-bvas-lagos-2026-11-28.json');
const OUT_REPORT = path.join(OUT_DIR, 'inec-mock-bvas-data-quality.md');

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const letters = (v) => clean(v).toUpperCase().replace(/[^A-Z]/g, '');
const cellText = (v) => (v && typeof v === 'object' ? v.text ?? v.result ?? (v.richText ? v.richText.map((r) => r.text).join('') : '') : v);
// Spelling variants observed in the source, mapped to the statutory LGA name.
const LGA_ALIASES = { SOMOLU: 'SHOMOLU', BADADGRY: 'BADAGRY' };

async function main() {
  const src = process.argv[2];
  if (!src) throw new Error('Usage: node src/seeders/convertInecMock.js <path-to-xlsx>');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(src);
  const ws = wb.worksheets[0];

  let headerRow = 0;
  ws.eachRow((row, i) => {
    if (!headerRow && row.values.slice(1).map((v) => clean(cellText(v)).toUpperCase()).includes('DELIMITATION')) headerRow = i;
  });
  if (!headerRow) throw new Error('Header row with DELIMITATION column not found');

  const excluded = [];
  const units = [];
  ws.eachRow((row, i) => {
    if (i <= headerRow) return;
    const [sn, , lgaCol, wardCol, puCol, codeCol] = row.values.slice(1).map((v) => clean(cellText(v)));
    if (!lgaCol && !puCol && !codeCol) return;
    const ref = `Row ${i} (S/N ${sn})`;
    if (!/^24-\d{2}-\d{2}-\d{3}$/.test(codeCol)) return excluded.push(`${ref}: malformed delimitation code "${codeCol}" — ${puCol}, ${wardCol}, ${lgaCol}`);
    const lgaIndex = Number(codeCol.slice(3, 5)) - 1;
    const lga = LAGOS_LGAS[lgaIndex];
    if (!lga) return excluded.push(`${ref}: unknown LGA code in "${codeCol}"`);
    const colName = LGA_ALIASES[letters(lgaCol)] || letters(lgaCol);
    if (colName !== letters(lga.name)) {
      return excluded.push(`${ref}: LGA column "${lgaCol}" conflicts with delimitation ${codeCol} (= ${lga.name}) — ${puCol}, ward "${wardCol}"`);
    }
    if (!wardCol || !puCol) return excluded.push(`${ref}: missing ward or polling-unit name`);
    units.push({ lga: lga.name, wardCode: codeCol.slice(0, 8), wardName: wardCol, code: codeCol, name: puCol });
  });

  // Resolve one name per ward code.
  const wardVariants = new Map();
  for (const u of units) {
    if (!wardVariants.has(u.wardCode)) wardVariants.set(u.wardCode, new Map());
    const m = wardVariants.get(u.wardCode);
    m.set(u.wardName, (m.get(u.wardName) || 0) + 1);
  }
  const wardConflicts = [];
  const wards = [...wardVariants].map(([code, variants]) => {
    const sorted = [...variants].sort((a, b) => b[1] - a[1]);
    if (sorted.length > 1) wardConflicts.push(`${code}: used "${sorted[0][0]}"; source also has ${sorted.slice(1).map(([n, c]) => `"${n}" (${c})`).join(', ')}`);
    const lga = LAGOS_LGAS[Number(code.slice(3, 5)) - 1].name;
    return { code, name: sorted[0][0], lga };
  });
  // Different ward codes sharing one name within an LGA (kept as separate wards, identified by code).
  const nameGroups = {};
  for (const w of wards) (nameGroups[`${w.lga}|${w.name.toUpperCase()}`] ||= []).push(w.code);
  const sharedNames = Object.entries(nameGroups).filter(([, codes]) => codes.length > 1).map(([k, codes]) => `${k.split('|')[0]}: "${k.split('|')[1]}" is used by wards ${codes.join(' and ')} — kept as separate wards, distinguished by INEC code`);
  const pollingUnits = units.map((u) => ({ code: u.code, name: u.name, wardCode: u.wardCode, lga: u.lga }));

  const dupes = pollingUnits.filter((p, i) => pollingUnits.findIndex((q) => q.code === p.code) !== i);
  if (dupes.length) throw new Error(`Duplicate PU codes: ${dupes.map((d) => d.code).join(', ')}`);

  const dataset = {
    source: 'INEC Lagos — Mock Accreditation & Result Upload Exercise using BVAS (polling-unit list)',
    sourceFile: path.basename(src),
    exercise: { name: 'INEC Mock Accreditation & Result Upload Exercise (BVAS)', date: '2026-11-28', window: '08:30–14:30 WAT' },
    generatedAt: new Date().toISOString(),
    counts: { lgas: new Set(wards.map((w) => w.lga)).size, wards: wards.length, pollingUnits: pollingUnits.length, excludedRows: excluded.length },
    wards: wards.sort((a, b) => a.code.localeCompare(b.code)),
    pollingUnits: pollingUnits.sort((a, b) => a.code.localeCompare(b.code)),
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(dataset, null, 1));

  const perLga = LAGOS_LGAS.map((l) => `| ${l.name} | ${l.inecCode} | ${wards.filter((w) => w.lga === l.name).length} | ${pollingUnits.filter((p) => p.lga === l.name).length} |`);
  fs.writeFileSync(
    OUT_REPORT,
    [
      '# INEC mock BVAS dataset — data-quality report',
      '',
      `Source: \`${path.basename(src)}\` — ${dataset.source}, ${dataset.exercise.date}, ${dataset.exercise.window}.`,
      `Generated by \`src/seeders/convertInecMock.js\` on ${dataset.generatedAt}.`,
      '',
      `Imported: **${wards.length} wards** and **${pollingUnits.length} polling units** across ${dataset.counts.lgas} LGAs. Excluded rows: **${excluded.length}**.`,
      '',
      'The file contains no coordinates, so these polling units appear in the directory, not as map markers.',
      '',
      '## Excluded rows (not imported — confirm against the INEC source and add manually if correct)',
      '',
      ...(excluded.length ? excluded.map((e) => `- ${e}`) : ['- None']),
      '',
      '## Ward name variants in the source',
      '',
      'Wards are identified by INEC ward code. Where the source spells a ward differently across rows, the most frequent spelling was used:',
      '',
      ...(wardConflicts.length ? wardConflicts.map((c) => `- ${c}`) : ['- None']),
      '',
      '## Different wards sharing a name',
      '',
      ...(sharedNames.length ? sharedNames.map((c) => `- ${c}`) : ['- None']),
      '',
      '## Coverage by LGA',
      '',
      '| LGA | INEC code | Wards | Polling units |',
      '|---|---|---|---|',
      ...perLga,
      '',
    ].join('\n')
  );
  console.log(`[inec] ${wards.length} wards, ${pollingUnits.length} polling units, ${excluded.length} excluded → ${path.relative(process.cwd(), OUT_JSON)}`);
  excluded.forEach((e) => console.log('  excluded:', e));
  wardConflicts.forEach((c) => console.log('  ward variant:', c));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
