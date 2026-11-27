/**
 * End-to-end acceptance test for the 15-step demonstration workflow.
 * Runs against a running API with demonstration data:
 *   API_URL=http://localhost:5000 node tests/e2e.js
 */
import { io } from 'socket.io-client';

const BASE = process.env.API_URL || 'http://localhost:5000';
const API = `${BASE}/api`;
const PASSWORD = 'Demo@2026!';
const ACC = {
  super: 'superadmin@demo.situationroom.ng',
  state: 'stateadmin@demo.situationroom.ng',
  lga: 'lga.ikeja@demo.situationroom.ng',
  ward: 'ward.ikeja@demo.situationroom.ng',
  observer: 'observer@demo.situationroom.ng',
  verifier: 'verifier@demo.situationroom.ng',
  viewer: 'viewer@demo.situationroom.ng',
};

let passed = 0;
let failed = 0;
const results = [];
function check(name, cond, extra) {
  if (cond) {
    passed++;
    results.push(`  ✔ ${name}`);
  } else {
    failed++;
    results.push(`  ✘ ${name}${extra ? ` — ${typeof extra === 'string' ? extra : JSON.stringify(extra).slice(0, 300)}` : ''}`);
  }
  console.log(results.at(-1));
}

async function call(token, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, type };
}
const get = (t, p) => call(t, 'GET', p);
const post = (t, p, b) => call(t, 'POST', p, b);
const patch = (t, p, b) => call(t, 'PATCH', p, b);

async function login(email) {
  const r = await post(null, '/auth/login', { email, password: PASSWORD });
  if (r.status !== 200) throw new Error(`Login failed for ${email}: ${JSON.stringify(r.data)}`);
  return r.data;
}

function listen(token) {
  const socket = io(BASE, { auth: { token }, transports: ['websocket'] });
  const events = [];
  socket.onAny((event, payload) => events.push({ event, payload }));
  const waitFor = (event, pred = () => true, ms = 5000) =>
    new Promise((resolve) => {
      const found = events.find((e) => e.event === event && pred(e.payload));
      if (found) return resolve(found.payload);
      const t = setTimeout(() => resolve(null), ms);
      socket.on(event, (p) => {
        if (pred(p)) {
          clearTimeout(t);
          resolve(p);
        }
      });
    });
  const ready = new Promise((r) => socket.on('connected', r));
  return { socket, events, waitFor, ready };
}

async function main() {
  console.log(`\nAPC Lagos Situation Room — acceptance test against ${BASE}\n`);

  // 0. Start from a fresh demonstration dataset so the test is repeatable.
  if (process.env.SKIP_RESET !== 'true') {
    const pre = await login(ACC.super);
    const reset = await post(pre.token, '/admin/demo/reset');
    check('demonstration data reset', reset.status === 200, reset.data);
  }

  // 1. Super Admin logs in
  console.log('1. Super Admin login');
  const sa = await login(ACC.super);
  check('super admin receives token and full permissions', sa.token && sa.user.permissions.includes('demo:reset'));
  const bad = await post(null, '/auth/login', { email: ACC.super, password: 'wrong-password' });
  check('wrong password rejected with 401', bad.status === 401);
  const noAuth = await get(null, '/dashboard/overview');
  check('unauthenticated API access rejected', noAuth.status === 401);

  const saSocket = listen(sa.token);
  await saSocket.ready;
  check('super admin real-time socket connected', true);

  // 2. Executive dashboard loads
  console.log('2. Executive dashboard');
  const dash1 = await get(sa.token, '/dashboard/overview');
  const s1 = dash1.data.stats;
  check('dashboard loads', dash1.status === 200, dash1.data);
  check('dashboard reports 20 LGAs from database', s1.lgas === 20, s1.lgas);
  check('dashboard has polling units, agents and reports', s1.pollingUnits > 0 && s1.agentsRegistered > 0 && s1.reportsReceived > 0, s1);
  check('coverage chart rows for all 20 LGAs', dash1.data.coverage.rows.length === 20);

  // 3. Admin views Lagos LGAs
  console.log('3. View LGAs');
  const lgas = await get(sa.token, '/lgas');
  check('20 LGAs listed', lgas.data.items.length === 20);
  check('Ikeja present with statistics', lgas.data.items.some((l) => l.name === 'Ikeja' && l.stats));
  const ikeja = lgas.data.items.find((l) => l.name === 'Ikeja');
  const ikejaDetail = await get(sa.token, `/lgas/${ikeja._id}`);
  check('LGA detail lists wards with coverage', ikejaDetail.data.wards.length > 0);

  // 4. Admin filters polling units
  console.log('4. Filter polling units');
  const puAll = await get(sa.token, `/polling-units?lga=${ikeja._id}&limit=200`);
  check('polling units filtered by LGA', puAll.data.items.length > 0 && puAll.data.items.every((p) => p.lga._id === ikeja._id));
  const puNone = await get(sa.token, `/polling-units?lga=${ikeja._id}&status=no_report&limit=200`);
  check('status filter returns only units with no report', puNone.data.items.every((p) => p.reporting.status === 'no_report'), puNone.data.items.map((p) => p.reporting.status));
  const sampleCode = puAll.data.items[0].code;
  const puSearch = await get(sa.token, `/polling-units?q=${encodeURIComponent(sampleCode)}`);
  check('search by INEC polling-unit code', puSearch.data.items.some((p) => p.code === sampleCode) && /^24-11-\d{2}-\d{3}$/.test(sampleCode), sampleCode);
  const lagosTotals = (await get(sa.token, '/dashboard/overview')).data.stats;
  check('INEC geography loaded (245 wards, 488 polling units)', lagosTotals.wards === 245 && lagosTotals.pollingUnits === 488, [lagosTotals.wards, lagosTotals.pollingUnits]);

  // 5. Field observer logs in
  console.log('5. Field observer login');
  const obs = await login(ACC.observer);
  check('observer logged in, linked to an assigned polling unit', !!obs.user.agent?.pollingUnit);
  const prof = await get(obs.token, '/observer/me');
  check('observer profile loads', prof.status === 200, prof.data);
  const obsDash = await get(obs.token, '/dashboard/overview');
  check('observer blocked from executive dashboard (backend RBAC)', obsDash.status === 403);
  const dashBefore = (await get(sa.token, '/dashboard/overview')).data.stats;
  const ci = await post(obs.token, '/observer/checkin', {});
  check('observer checks in', ci.status === 200 && ci.data.checkedInAt);

  // 6. Observer submits a simulated report
  console.log('6. Observer submits report');
  const puId = prof.data.agent.pollingUnit._id;
  const otherPu = puAll.data.items.find((p) => p._id !== puId);
  const wrongPu = await post(obs.token, '/reports', { pollingUnit: otherPu._id, action: 'draft' });
  check('observer cannot report on an unassigned polling unit', wrongPu.status === 403);
  const draft = await post(obs.token, '/reports', { pollingUnit: puId, action: 'draft', arrivalTime: new Date(Date.now() - 3600e3).toISOString(), observations: 'Draft in progress' });
  check('draft saved', [200, 201].includes(draft.status) && draft.data.status === 'draft', draft.data);
  const incomplete = await patch(obs.token, `/reports/${draft.data._id}`, { action: 'submit' });
  check('incomplete report cannot be finally submitted', incomplete.status === 400);
  const clientSubmissionId = `e2e-${Date.now()}-abcdef`;
  const submitBody = {
    action: 'submit',
    clientSubmissionId,
    arrivalTime: new Date(Date.now() - 3600e3).toISOString(),
    inecOfficialsCount: 3,
    apcAgentPresent: 'yes',
    bvasPerformance: 'good',
    accreditationChallenges: '',
    transmission: 'successful',
    votingSmoothness: 'smooth',
    votersPresent: 42,
    observations: 'Process orderly. Officials present. (Acceptance test)',
  };
  const submitted = await patch(obs.token, `/reports/${draft.data._id}`, submitBody);
  check('report finally submitted', submitted.status === 200 && submitted.data.status === 'submitted', submitted.data);
  const reportId = submitted.data._id;
  const retry = await patch(obs.token, `/reports/${draft.data._id}`, submitBody);
  check('retried submission is not duplicated', retry.status === 409 || retry.data.duplicate === true, retry.status);
  const dup = await post(obs.token, '/reports', { pollingUnit: puId, ...submitBody, clientSubmissionId: `e2e-other-${Date.now()}` });
  check('second final report for same PU rejected (409)', dup.status === 409);

  // 7. Report appears in the central dashboard (REST + real time)
  console.log('7. Central dashboard updates');
  const rtReport = await saSocket.waitFor('report:new', (p) => p._id === reportId);
  check('real-time report:new event received by admin', !!rtReport);
  const rtPu = await saSocket.waitFor('pu:status', (p) => String(p.pollingUnit) === puId);
  check('real-time polling-unit status update received', rtPu?.status === 'awaiting_verification', rtPu);
  const rtNotif = await saSocket.waitFor('notification:new', (p) => p.type === 'report.submitted');
  check('administrator notified of new report', !!rtNotif);
  const dashAfter = (await get(sa.token, '/dashboard/overview')).data.stats;
  check('reports received increased by 1', dashAfter.reportsReceived === dashBefore.reportsReceived + 1, [dashBefore.reportsReceived, dashAfter.reportsReceived]);
  check('awaiting verification increased by 1', dashAfter.reportsAwaiting === dashBefore.reportsAwaiting + 1);
  check('reporting polling units increased by 1', dashAfter.pusReporting === dashBefore.pusReporting + 1);
  check('agents checked in increased by 1', dashAfter.agentsCheckedIn === dashBefore.agentsCheckedIn + 1);

  // 8. Verification officer reviews the report
  console.log('8. Verification review');
  const vo = await login(ACC.verifier);
  const queue = await get(vo.token, '/verification/queue?bucket=pending&limit=200');
  check('report is in verification queue', queue.data.items.some((r) => r._id === reportId) || queue.data.total > 0);
  const ws = await get(vo.token, `/verification/reports/${reportId}`);
  check('verification workspace shows original submission', ws.status === 200 && ws.data.report.original?.transmission === 'successful' && ws.data.report.original?.votersPresent === 42);
  check('automated checks show observer assignment and check-in', ws.data.automatedChecks.observerAssigned && ws.data.automatedChecks.observerCheckedIn);
  const start = await post(vo.token, `/verification/reports/${reportId}/start`);
  check('review started (Under Verification)', start.data.report?.status === 'under_verification', start.data);
  const obsVerify = await post(obs.token, `/verification/reports/${reportId}/decision`, { decision: 'verify', notes: 'self approve attempt' });
  check('observer cannot verify reports (403)', obsVerify.status === 403);
  const noChecklist = await post(vo.token, `/verification/reports/${reportId}/decision`, { decision: 'verify', notes: 'Looks consistent' });
  check('approval requires the verification checklist', noChecklist.status === 400);

  // 9. Verification decision recorded
  console.log('9. Verification decision');
  const decision = await post(vo.token, `/verification/reports/${reportId}/decision`, {
    decision: 'verify',
    notes: 'Consistent with observer assignment and check-in record.',
    checks: { pollingUnitMatches: true, observerAssigned: true, timestampsConsistent: true, corroborated: false },
  });
  check('report verified', decision.data.report?.status === 'verified', decision.data);
  check('reviewer identity and timestamp recorded', decision.data.report?.verification?.reviewer?.name && decision.data.report?.verification?.decidedAt);
  const full = await get(sa.token, `/reports/${reportId}`);
  check('verification trail preserved (start + decision records)', full.data.verificationRecords.length >= 2);
  const amend = await post(obs.token, `/reports/${reportId}/amendments`, { reason: 'Transmission confirmed as delayed with presiding officer', transmission: 'delayed' });
  check('amendment recorded and report returned to review', amend.status === 200 && amend.data.status === 'awaiting_review' && amend.data.amendments.length === 1, amend.data);
  const afterAmend = await get(sa.token, `/reports/${reportId}`);
  check('original submission preserved after amendment', afterAmend.data.original.transmission === 'successful' && afterAmend.data.transmission === 'delayed');
  // Re-verify after amendment
  await post(vo.token, `/verification/reports/${reportId}/start`);
  await post(vo.token, `/verification/reports/${reportId}/decision`, {
    decision: 'verify', notes: 'Amendment reviewed and accepted.', checks: { pollingUnitMatches: true, observerAssigned: true, timestampsConsistent: true },
  });

  // 10. Authorised administrator creates an incident
  console.log('10. Incident creation');
  const lc = await login(ACC.lga);
  const lcSocket = listen(lc.token);
  await lcSocket.ready;
  const sups = await get(sa.token, `/incidents/supervisors?pollingUnit=${puId}`);
  const lgaCoordUser = sups.data.find((u) => u.role === 'lga_coordinator');
  check('eligible supervisors include the Ikeja LGA coordinator', !!lgaCoordUser);
  const incBefore = (await get(sa.token, '/dashboard/overview')).data.stats.openIncidents;
  const inc = await post(sa.token, '/incidents', {
    pollingUnit: puId,
    category: 'administrative_delay',
    title: 'Late arrival of polling officials (acceptance test)',
    description: 'Observer documented that polling officials arrived after the scheduled time. Pending confirmation.',
    priority: 'high',
    assignedSupervisor: lgaCoordUser._id,
  });
  check('incident created and assigned', inc.status === 201 && inc.data.status === 'assigned', inc.data);
  check('incident is unconfirmed by default (not presented as fact)', inc.data.confirmation === 'unconfirmed');
  const viewerTry = await login(ACC.viewer);
  const viewerCreate = await post(viewerTry.token, '/incidents', { pollingUnit: puId, category: 'other', title: 'Viewer attempt', description: 'Should be rejected by backend' });
  check('viewer cannot create incidents (403)', viewerCreate.status === 403);

  // 11. Supervisor receives notification
  console.log('11. Supervisor notification');
  const supNotif = await lcSocket.waitFor('notification:new', (p) => p.type === 'incident.assigned' && p.link.includes(inc.data._id));
  check('supervisor receives real-time notification', !!supNotif);
  const lcNotifs = await get(lc.token, '/notifications?unread=true');
  check('notification stored for supervisor', lcNotifs.data.items.some((n) => n.link.includes(inc.data._id)));
  const rtInc = await saSocket.waitFor('incident:new', (p) => p._id === inc.data._id);
  check('incident:new broadcast to dashboard', !!rtInc);
  const incAfter = (await get(sa.token, '/dashboard/overview')).data.stats.openIncidents;
  check('open incident count increased', incAfter === incBefore + 1, [incBefore, incAfter]);

  // 12. Supervisor updates the incident
  console.log('12. Supervisor updates incident');
  const noNotes = await patch(lc.token, `/incidents/${inc.data._id}/status`, { status: 'resolved' });
  check('resolution requires notes', noNotes.status === 400);
  const resolved = await patch(lc.token, `/incidents/${inc.data._id}/status`, { status: 'resolved', resolutionNotes: 'Officials arrived; process commenced. Confirmed with ward supervisor.' });
  check('supervisor resolves incident', resolved.status === 200 && resolved.data.status === 'resolved' && resolved.data.resolvedAt, resolved.data);
  const incDetail = await get(sa.token, `/incidents/${inc.data._id}`);
  check('incident history records each change', incDetail.data.history.length >= 3);
  const ward = await login(ACC.ward);
  const outOfScope = await get(ward.token, `/polling-units/${otherPu._id}`);
  check('ward coordinator blocked from records outside their ward', outOfScope.status === 403 || otherPu.ward._id === ward.user.assignedWard?._id);

  // 13. Analytics reflect database changes
  console.log('13. Analytics');
  const an = await get(sa.token, '/analytics');
  check('analytics loads', an.status === 200);
  check('analytics verified count matches dashboard', an.data.stats.reportsVerified === (await get(sa.token, '/dashboard/overview')).data.stats.reportsVerified);
  check('analytics includes resolved incident', an.data.incidents.byStatus.resolved >= 1);
  const ikejaRow = an.data.byLga.find((r) => r.name === 'Ikeja');
  check('Ikeja coverage row present', ikejaRow && ikejaRow.reports > 0);
  const csv = await get(sa.token, '/analytics/export.csv?dataset=lga');
  check('analytics CSV export', csv.status === 200 && csv.data.toString().includes('Coverage %'));
  const apdf = await get(sa.token, '/analytics/export.pdf');
  check('analytics PDF export', apdf.status === 200 && apdf.data.subarray(0, 4).toString() === '%PDF');

  // 14. Admin generates a PDF situation report
  console.log('14. Situation report');
  const sr = await post(sa.token, '/situation-reports', { title: 'Acceptance Test Situation Report' });
  check('situation report generated', sr.status === 201 && sr.data.reference, sr.data);
  check('situation report labelled as demonstration data', sr.data.containsDemoData === true);
  const pdf = await get(sa.token, `/situation-reports/${sr.data._id}/pdf`);
  check('situation report PDF downloads', pdf.status === 200 && pdf.data.subarray(0, 4).toString() === '%PDF' && pdf.data.length > 5000, pdf.data.length);
  const srcsv = await get(sa.token, `/situation-reports/${sr.data._id}/csv`);
  check('situation report CSV downloads', srcsv.status === 200 && srcsv.data.toString().includes('DEMONSTRATION DATA'));

  // 15. Viewer accesses read-only information
  console.log('15. Viewer read-only access');
  const vw = viewerTry;
  const vDash = await get(vw.token, '/dashboard/overview');
  check('viewer can read executive dashboard', vDash.status === 200);
  const vSr = await get(vw.token, '/situation-reports');
  check('viewer can read situation reports', vSr.status === 200);
  const vUsers = await get(vw.token, '/users');
  check('viewer cannot access user management (403)', vUsers.status === 403);
  const vSettings = await call(vw.token, 'PUT', '/settings', { notifyOnNewReport: false });
  check('viewer cannot change settings (403)', vSettings.status === 403);
  const vVerify = await post(vw.token, `/verification/reports/${reportId}/start`);
  check('viewer cannot verify (403)', vVerify.status === 403);
  const vMember = await get(vw.token, '/membership');
  check('viewer cannot access membership register (403)', vMember.status === 403);
  const vAgents = await get(vw.token, '/agents');
  check('viewer cannot access agent contact records (403)', vAgents.status === 403);
  const stMember = await get((await login(ACC.state)).token, '/membership');
  check('state admin cannot access restricted membership register (403)', stMember.status === 403);

  // Printable monitor report sheets
  console.log('Printable report sheets');
  const wardId = ikejaDetail.data.wards[0]._id;
  const wardPdf = await get(sa.token, `/print/report-sheets?ward=${wardId}`);
  check('ward report sheets PDF (one page per polling unit)', wardPdf.status === 200 && wardPdf.data.subarray(0, 4).toString() === '%PDF');
  const blankPdf = await get(vw.token, '/print/report-sheets?blank=1');
  check('blank report sheet available to read-only roles', blankPdf.status === 200);
  const obsPdf = await get(obs.token, '/print/report-sheets');
  check('observer can print their own polling unit sheet', obsPdf.status === 200 && obsPdf.data.subarray(0, 4).toString() === '%PDF');
  const otherLga = lgas.data.items.find((l) => l.name === 'Surulere');
  const lcOther = await get(lc.token, `/print/report-sheets?lga=${otherLga._id}`);
  check('LGA coordinator cannot print another LGA (403)', lcOther.status === 403);
  const an2 = await get(sa.token, '/analytics');
  check('analytics summarises monitor sheet answers', an2.data.monitorSheet.sheetReports > 0 && an2.data.monitorSheet.bvasPerformance.good > 0);

  // Security spot checks
  console.log('Security checks');
  const meRes = await get(sa.token, '/auth/me');
  check('password hash never returned', !JSON.stringify(meRes.data).includes('passwordHash'));
  const lcAgents = await get(lc.token, '/agents?limit=200');
  check('LGA coordinator only sees agents in own LGA', lcAgents.data.items.every((a) => a.lga._id === lc.user.assignedLga._id));
  const audit = await get(sa.token, '/audit-logs?limit=100');
  const actions = new Set(audit.data.items.map((a) => a.action));
  check('audit log captured report, verification and incident actions', ['report.submitted', 'verification.verify', 'incident.created', 'incident.status_changed'].every((a) => actions.has(a)), [...actions]);

  saSocket.socket.close();
  lcSocket.socket.close();
  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
