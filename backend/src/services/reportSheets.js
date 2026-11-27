import PDFDocument from 'pdfkit';

/**
 * Printable "Polling Units Monitor's Report Sheet" — one A4 page per polling unit,
 * pre-filled with LGA, ward and polling unit. Mirrors the paper form issued for the
 * 2027 elections mock accreditation and voting exercise, with tick boxes for fixed answers
 * so paper returns can be entered into the platform consistently.
 */
const INK = '#111111';
const MUTED = '#555555';

function line(doc, x1, x2, y) {
  doc.save().moveTo(x1, y).lineTo(x2, y).dash(2, { space: 2 }).lineWidth(0.8).strokeColor('#333333').stroke().undash().restore();
}

function box(doc, x, y, label) {
  doc.save().rect(x, y, 10, 10).lineWidth(0.9).strokeColor('#222222').stroke().restore();
  doc.font('Helvetica').fontSize(10).fillColor(INK).text(label, x + 14, y + 0.5, { lineBreak: false });
  return x + 14 + doc.widthOfString(label) + 16;
}

function field(doc, label, value, y, { valueX = 300 } = {}) {
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(label, 72, y, { width: valueX - 80 });
  if (value) doc.font('Helvetica').fontSize(10.5).fillColor(INK).text(value, valueX, y, { width: 523 - valueX });
  line(doc, valueX, 523, y + 14);
  return y + 30;
}

function choices(doc, label, options, y, { indent = 72, labelWidth = 200 } = {}) {
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(label, indent, y, { width: labelWidth });
  let x = indent + labelWidth + 8;
  for (const o of options) {
    if (x + doc.widthOfString(o) + 30 > 530) {
      y += 18;
      x = indent + labelWidth + 8;
    }
    x = box(doc, x, y, o);
  }
  return y + 28;
}

function sheet(doc, pu, meta) {
  const c = (t, y, opts = {}) => doc.text(t, 72, y, { width: 451, align: 'center', ...opts });
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(12);
  c('EPM', 54);
  c('LAGOS STATE', 74);
  doc.fontSize(12.5);
  c('2027 ELECTIONS – MOCK ACCREDITATION AND VOTING EXERCISE', 100, { underline: true });
  doc.fontSize(12);
  doc.text("POLLING UNITS MONITOR'S REPORT SHEET", 72, 140, { underline: true });

  let y = 172;
  y = field(doc, 'LGA', pu?.lga || '', y);
  y = field(doc, 'WARD', pu?.ward || '', y);
  y = field(doc, 'POLLING UNIT', pu ? `${pu.name}` : '', y);
  if (pu?.code) {
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`INEC code: ${pu.code}`, 300, y - 12);
    y += 4;
  }
  y = field(doc, 'TIME OF ARRIVAL OF INEC OFFICIALS', '', y);
  y = field(doc, 'HOW MANY INEC OFFICIALS', '', y);
  y = choices(doc, 'IS APC PARTY AGENT PRESENT', ['Yes', 'No'], y, { labelWidth: 220 });

  doc.font('Helvetica-Bold').fontSize(11.5).fillColor(INK).text('ACCREDITATION', 72, y + 4, { underline: true });
  y += 30;
  y = choices(doc, 'I.    BVAS PERFORMANCE', ['Good', 'Fair', 'Poor'], y, { labelWidth: 200 });
  doc.font('Helvetica-Bold').fontSize(11).text('II.   CHALLENGES – (IF ANY)', 72, y);
  line(doc, 300, 523, y + 14);
  line(doc, 90, 523, y + 34);
  y += 50;
  y = choices(doc, 'III.  TRANSMISSION', ['Successful', 'Delayed', 'Failed'], y, { labelWidth: 200 });

  doc.font('Helvetica-Bold').fontSize(11.5).fillColor(INK).text('VOTING', 72, y + 4, { underline: true });
  y += 30;
  y = choices(doc, 'HOW SMOOTH', ['Very smooth', 'Smooth', 'Some difficulties', 'Not smooth'], y, { labelWidth: 110 });
  y = field(doc, 'HOW MANY VOTERS PRESENT', '', y);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text('ANY OBSERVATIONS OR SUGGESTIONS', 72, y);
  line(doc, 320, 523, y + 14);
  for (let i = 1; i <= 3; i++) line(doc, 72, 523, y + 14 + i * 22);
  y += 110;

  line(doc, 72, 260, y);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text('MONITOR NAME/PHONE', 72, y + 8);

  doc.font('Helvetica').fontSize(7.5).fillColor(MUTED);
  // Footer carries only the PU reference: these sheets are used for the real exercise on paper.
  const foot = [pu?.code ? `INEC PU ${pu.code}` : 'Blank sheet', 'Enter this report in the APC Lagos Situation Room field portal'].join('  ·  ');
  doc.text(foot, 72, 790, { width: 451, align: 'center', lineBreak: false });
}

/** Streams a PDF with one report sheet per polling unit (or a single blank sheet). */
export function renderReportSheets(stream, pollingUnits, meta) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 40, bottom: 20, left: 72, right: 72 }, autoFirstPage: false, info: { Title: "Polling Units Monitor's Report Sheet" } });
  doc.pipe(stream);
  const list = pollingUnits.length ? pollingUnits : [null];
  for (const pu of list) {
    doc.addPage();
    sheet(doc, pu, meta);
  }
  doc.end();
}
