import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { INCIDENT_CATEGORY_LABELS } from '../config/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Official logo is only used when supplied by the party. No logo is fabricated. */
const LOGO_CANDIDATES = ['apc-logo.png', 'apc-logo.jpg'].map((f) => path.resolve(__dirname, '../assets/brand', f));

const C = {
  green: '#0B6B3A',
  greenDark: '#064227',
  gold: '#D4A017',
  ink: '#1F2933',
  muted: '#5F6B76',
  line: '#D9E2DC',
  zebra: '#F3F7F4',
  red: '#B42318',
};

const fmt = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WAT' : '—';
const num = (n) => (n ?? 0).toLocaleString('en-GB');

function header(doc, { title, subtitle, demo }) {
  const w = doc.page.width;
  doc.rect(0, 0, w, 86).fill(C.greenDark);
  doc.rect(0, 86, w, 4).fill(C.gold);
  const logo = LOGO_CANDIDATES.find((p) => fs.existsSync(p));
  let x = 40;
  if (logo) {
    doc.image(logo, 40, 18, { height: 50 });
    x = 104;
  }
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(16).text('APC LAGOS', x, 22);
  doc.font('Helvetica').fontSize(9).fillColor('#CFE8D8').text('ELECTION OPERATIONS AND SITUATION ROOM', x, 42, { characterSpacing: 1 });
  doc.fontSize(8).fillColor('#CFE8D8').text('Centralised Election Monitoring, Field Reporting and Operational Intelligence', x, 56);
  if (demo) {
    doc.roundedRect(w - 210, 28, 170, 26, 4).fill(C.gold);
    doc.fillColor(C.greenDark).font('Helvetica-Bold').fontSize(8).text('DEMONSTRATION ENVIRONMENT', w - 210, 34, { width: 170, align: 'center' });
    doc.font('Helvetica').fontSize(6.5).text('Simulated data — not operational figures', w - 210, 44, { width: 170, align: 'center' });
  }
  doc.fillColor(C.ink).font('Helvetica-Bold').fontSize(17).text(title, 40, 108, { width: w - 80 });
  if (subtitle) doc.font('Helvetica').fontSize(9.5).fillColor(C.muted).text(subtitle, 40, doc.y + 2, { width: w - 80 });
  doc.moveDown(0.8);
}

function sectionTitle(doc, text) {
  ensureSpace(doc, 60);
  doc.moveDown(0.6);
  const y = doc.y;
  doc.rect(40, y, 4, 14).fill(C.gold);
  doc.fillColor(C.greenDark).font('Helvetica-Bold').fontSize(11.5).text(text.toUpperCase(), 52, y + 1, { characterSpacing: 0.5 });
  doc.moveDown(0.5);
}

function ensureSpace(doc, needed) {
  if (doc.y + needed > doc.page.height - 60) doc.addPage();
}

function metaTable(doc, rows) {
  const x = 40;
  const w = doc.page.width - 80;
  for (const [k, v] of rows) {
    const y = doc.y;
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(C.muted).text(k, x, y, { width: 140 });
    doc.font('Helvetica').fontSize(9).fillColor(C.ink).text(v || '—', x + 145, y, { width: w - 145 });
    doc.moveDown(0.25);
  }
}

function kpiGrid(doc, items) {
  const cols = 4;
  const gap = 8;
  const w = (doc.page.width - 80 - gap * (cols - 1)) / cols;
  const h = 48;
  ensureSpace(doc, Math.ceil(items.length / cols) * (h + gap) + 10);
  const top = doc.y;
  items.forEach((it, i) => {
    const x = 40 + (i % cols) * (w + gap);
    const y = top + Math.floor(i / cols) * (h + gap);
    doc.roundedRect(x, y, w, h, 4).lineWidth(0.8).strokeColor(C.line).fillAndStroke('#FFFFFF', C.line);
    doc.rect(x, y, 3, h).fill(it.accent || C.green);
    doc.fillColor(C.muted).font('Helvetica').fontSize(7.5).text(it.label.toUpperCase(), x + 10, y + 8, { width: w - 16 });
    doc.fillColor(C.ink).font('Helvetica-Bold').fontSize(15).text(it.value, x + 10, y + 22, { width: w - 16 });
  });
  doc.y = top + Math.ceil(items.length / cols) * (h + gap);
  doc.x = 40;
}

function table(doc, columns, rows, { fontSize = 8 } = {}) {
  const x0 = 40;
  const totalW = doc.page.width - 80;
  const widths = columns.map((c) => (c.width || 1) * totalW / columns.reduce((a, c2) => a + (c2.width || 1), 0));
  const rowH = fontSize + 9;
  const drawHeader = () => {
    const y = doc.y;
    doc.rect(x0, y, totalW, rowH + 2).fill(C.green);
    let x = x0;
    columns.forEach((c, i) => {
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(fontSize - 0.5).text(c.label, x + 4, y + 5, { width: widths[i] - 8, align: c.align || 'left', lineBreak: false, ellipsis: true });
      x += widths[i];
    });
    doc.y = y + rowH + 2;
  };
  drawHeader();
  rows.forEach((r, ri) => {
    if (doc.y + rowH > doc.page.height - 60) {
      doc.addPage();
      drawHeader();
    }
    const y = doc.y;
    if (ri % 2 === 0) doc.rect(x0, y, totalW, rowH).fill(C.zebra);
    let x = x0;
    columns.forEach((c, i) => {
      const v = typeof c.value === 'function' ? c.value(r) : r[c.value];
      doc.fillColor(c.color?.(r) || C.ink).font(c.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize)
        .text(String(v ?? '—'), x + 4, y + 4.5, { width: widths[i] - 8, align: c.align || 'left', lineBreak: false, ellipsis: true });
      x += widths[i];
    });
    doc.y = y + rowH;
  });
  doc.x = x0;
  doc.moveDown(0.4);
}

function paragraph(doc, text) {
  ensureSpace(doc, 40);
  doc.font('Helvetica').fontSize(9.5).fillColor(C.ink).text(text, 40, doc.y, { width: doc.page.width - 80, align: 'justify', lineGap: 2 });
  doc.moveDown(0.4);
}

function footer(doc, { reference, generatedAt, demo }) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.height - 36;
    // Prevent pdfkit from auto-paginating while writing in the bottom margin.
    const savedMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.moveTo(40, bottom - 6).lineTo(doc.page.width - 40, bottom - 6).lineWidth(0.5).strokeColor(C.line).stroke();
    doc.font('Helvetica').fontSize(7).fillColor(C.muted);
    doc.text(`${reference || ''}  ·  Generated ${fmt(generatedAt)}${demo ? '  ·  DEMONSTRATION DATA' : ''}  ·  RESTRICTED — authorised recipients only`, 40, bottom, { width: doc.page.width - 160, lineBreak: false });
    doc.text(`Page ${i + 1} of ${range.count}`, doc.page.width - 120, bottom, { width: 80, align: 'right', lineBreak: false });
    doc.page.margins.bottom = savedMargin;
  }
}

/** Renders a situation report snapshot to a PDF stream. */
export function renderSituationReportPdf(stream, sr) {
  const s = sr.snapshot;
  const demo = !!sr.containsDemoData;
  const doc = new PDFDocument({ size: 'A4', margins: { top: 40, bottom: 50, left: 40, right: 40 }, bufferPages: true, info: { Title: sr.title, Author: 'APC Lagos Election Operations and Situation Room' } });
  doc.pipe(stream);

  header(doc, { title: sr.title, subtitle: `${s.event.name}${s.scopeLabel ? ` · ${s.scopeLabel}` : ''}`, demo });
  metaTable(doc, [
    ['Reference', sr.reference],
    ['Election event', s.event.name],
    ['Reporting period', `${s.period.start ? fmt(s.period.start) : 'Start of event'}  to  ${fmt(s.period.end)}`],
    ['Coverage area', s.scopeLabel || 'Lagos State (all 20 LGAs)'],
    ['Data generated', fmt(s.generatedAt)],
    ['Prepared by', `${sr.preparedByName} (${sr.preparedByRoleLabel || sr.preparedByRole})`],
  ]);
  if (demo) {
    doc.moveDown(0.3);
    const y = doc.y;
    doc.roundedRect(40, y, doc.page.width - 80, 30, 4).fill('#FFF6DB');
    doc.fillColor('#7A5B00').font('Helvetica-Bold').fontSize(8.5).text('DEMONSTRATION DATA NOTICE', 50, y + 6);
    doc.font('Helvetica').fontSize(8).text('This report was generated from simulated demonstration records. Figures do not represent real election operations.', 50, y + 17, { width: doc.page.width - 100 });
    doc.y = y + 38;
  }

  sectionTitle(doc, 'Executive summary');
  paragraph(doc, sr.summary);

  sectionTitle(doc, 'Key figures');
  const o = s.overview;
  kpiGrid(doc, [
    { label: 'Polling units', value: num(o.pollingUnits) },
    { label: 'PUs reporting', value: `${num(o.pusReporting)} (${o.coveragePct}%)` },
    { label: 'PUs yet to report', value: num(o.pusNotReporting), accent: C.gold },
    { label: 'Reports received', value: num(o.reportsReceived) },
    { label: 'Reports verified', value: num(o.reportsVerified) },
    { label: 'Awaiting review', value: num(o.reportsAwaiting), accent: C.gold },
    { label: 'Reports rejected', value: num(o.reportsRejected), accent: C.red },
    { label: 'Agents checked in', value: `${num(o.agentsCheckedIn)} / ${num(o.agentsRegistered)}` },
    { label: 'Open incidents', value: num(o.openIncidents), accent: C.red },
    { label: 'Resolved / closed', value: num(o.resolvedIncidents) },
    { label: 'LGAs', value: num(o.lgas) },
    { label: 'Wards', value: num(o.wards) },
  ]);

  const m = s.monitorSheet;
  if (m?.sheetReports) {
    const pct = (obj, k) => {
      const tot = Object.values(obj || {}).reduce((a, b) => a + b, 0);
      return tot ? `${obj[k] || 0} (${Math.round(((obj[k] || 0) / tot) * 100)}%)` : '0';
    };
    sectionTitle(doc, "Monitor report sheet findings");
    kpiGrid(doc, [
      { label: 'BVAS performance: good', value: pct(m.bvasPerformance, 'good') },
      { label: 'BVAS performance: poor', value: pct(m.bvasPerformance, 'poor'), accent: C.red },
      { label: 'Transmission successful', value: pct(m.transmission, 'successful') },
      { label: 'Transmission failed', value: pct(m.transmission, 'failed'), accent: C.red },
      { label: 'Voting smooth / very smooth', value: String((m.votingSmoothness?.smooth || 0) + (m.votingSmoothness?.very_smooth || 0)) },
      { label: 'APC party agent present', value: pct(m.apcAgentPresent, 'yes') },
      { label: 'Voters present (total)', value: num(m.votersPresent) },
      { label: 'Reports noting challenges', value: num(m.reportsWithChallenges), accent: C.gold },
    ]);
  }

  sectionTitle(doc, `${s.groupLabel || 'LGA'}-level reporting statistics`);
  table(doc, [
    { label: s.groupLabel || 'LGA', value: 'name', width: 2.2, bold: true },
    { label: 'PUs', value: 'pollingUnits', align: 'right' },
    { label: 'Reporting', value: 'reporting', align: 'right' },
    { label: 'Coverage', value: (r) => `${r.coveragePct}%`, align: 'right', color: (r) => (r.coveragePct < 50 ? C.red : C.ink) },
    { label: 'Reports', value: 'reports', align: 'right' },
    { label: 'Verified', value: 'verified', align: 'right' },
    { label: 'Awaiting', value: 'awaiting', align: 'right' },
    { label: 'Open inc.', value: 'openIncidents', align: 'right' },
    { label: 'Check-in', value: (r) => `${r.checkedIn}/${r.agents}`, align: 'right' },
  ], s.lgaRows);

  sectionTitle(doc, 'Incident summary');
  if (!s.incidents.byCategory.length) paragraph(doc, 'No incidents were documented in this reporting period.');
  else {
    table(doc, [
      { label: 'Category', value: (r) => INCIDENT_CATEGORY_LABELS[r._id] || r._id, width: 3, bold: true },
      { label: 'Total', value: 'total', align: 'right' },
      { label: 'Open', value: 'open', align: 'right' },
      { label: 'Resolved / closed', value: 'resolved', align: 'right', width: 1.4 },
    ], s.incidents.byCategory);
    paragraph(doc, `Average time to resolution: ${s.incidents.avgResolutionMinutes != null ? `${s.incidents.avgResolutionMinutes} minutes` : 'not yet available'}. Incident entries are documented administrative observations and remain unconfirmed unless marked otherwise.`);
  }

  sectionTitle(doc, 'Outstanding administrative issues');
  if (!s.outstanding.length) paragraph(doc, 'There are no open incidents in this reporting period.');
  else {
    table(doc, [
      { label: 'Reference', value: 'reference', bold: true, width: 1.3 },
      { label: 'Issue', value: 'title', width: 2.6 },
      { label: 'PU', value: 'pu', width: 2 },
      { label: 'LGA', value: 'lga', width: 1.3 },
      { label: 'Priority', value: (r) => r.priority.toUpperCase(), color: (r) => (['high', 'critical'].includes(r.priority) ? C.red : C.ink) },
      { label: 'Status', value: (r) => r.status.replace('_', ' ') },
      { label: 'Confirmation', value: 'confirmation', width: 1.2 },
    ], s.outstanding, { fontSize: 7 });
  }

  if (s.notReporting?.length) {
    sectionTitle(doc, 'Lowest reporting coverage');
    table(doc, [
      { label: s.groupLabel || 'LGA', value: 'name', width: 2, bold: true },
      { label: 'PUs yet to report', value: 'notReporting', align: 'right', width: 1.4 },
      { label: 'Coverage', value: (r) => `${r.coveragePct}%`, align: 'right' },
    ], s.notReporting);
  }

  sectionTitle(doc, 'Data notes');
  paragraph(doc, 'Figures are drawn directly from the platform database at the time of generation. "Reporting" counts polling units with at least one finally submitted field report. Verified and unverified reports are shown separately; unverified reports have not yet been confirmed by a verification officer. Corrections to reports are recorded as amendments; original submissions are preserved.');

  footer(doc, { reference: sr.reference, generatedAt: s.generatedAt, demo });
  doc.end();
}
