import {
  User, LGA, Ward, PollingUnit, Agent, ElectionEvent, FieldReport, Incident, VerificationRecord,
  Notification, AuditLog, SituationReport, Setting, Counter,
} from '../models/index.js';
import { LAGOS_LGAS } from './lagosLgas.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demoAccounts.js';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';

/* Deterministic PRNG so every reset produces the same demonstration dataset shape. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fictional demonstration identities, generated from common given names and surnames.
const FIRST = ['Adebayo', 'Funmilayo', 'Chinedu', 'Aisha', 'Olumide', 'Ngozi', 'Tunde', 'Halima', 'Segun', 'Kemi', 'Ibrahim', 'Bisi', 'Emeka', 'Folake', 'Yusuf', 'Temitope', 'Damilola', 'Uche', 'Zainab', 'Kunle', 'Ronke', 'Babatunde', 'Amaka', 'Musa', 'Yetunde', 'Gbenga', 'Simisola', 'Femi', 'Nkechi', 'Rasheed', 'Toyin', 'Ifeoma', 'Wale', 'Hauwa', 'Dayo', 'Chioma'];
const LAST = ['Adeyemi', 'Okafor', 'Bello', 'Balogun', 'Eze', 'Ogunleye', 'Adewale', 'Nwosu', 'Lawal', 'Oladipo', 'Okonkwo', 'Salami', 'Afolabi', 'Danjuma', 'Akinola', 'Obi', 'Ogunbiyi', 'Abubakar', 'Adeleke', 'Onyeka', 'Ajayi', 'Ibekwe', 'Olatunji', 'Usman', 'Adebisi', 'Nnadi', 'Oyelaran', 'Bakare', 'Odunsi', 'Agbaje'];

const INCIDENT_TEMPLATES = [
  { category: 'missing_materials', title: 'Election materials not received at commencement', description: 'Observer documented that some election materials had not been received at the polling unit when accreditation was scheduled to begin. Awaiting confirmation from the supervising coordinator.' },
  { category: 'missing_materials', title: 'Incomplete materials reported', description: 'Observer noted that result sheets appeared incomplete on arrival. The observation has been logged for administrative follow-up.' },
  { category: 'administrative_delay', title: 'Late commencement of accreditation', description: 'Accreditation was observed to commence later than the scheduled time. Cause not yet established.' },
  { category: 'administrative_delay', title: 'Polling officials arrived late', description: 'Observer recorded the arrival of polling officials after the scheduled opening time.' },
  { category: 'technical_difficulty', title: 'Accreditation device difficulty observed', description: 'Observer documented intermittent difficulty with an accreditation device. Officials were attending to it at the time of the report.' },
  { category: 'technical_difficulty', title: 'Device battery concern recorded', description: 'Observer noted officials raising a concern about device battery level. Logged for awareness.' },
  { category: 'accessibility_issue', title: 'Limited access for elderly voters', description: 'Observer recorded that the polling unit entrance presented difficulty for elderly voters and persons with disabilities.' },
  { category: 'accessibility_issue', title: 'No priority queue observed', description: 'Observer noted that a priority queue for vulnerable voters was not visibly in place at the time of observation.' },
  { category: 'pu_interruption', title: 'Temporary pause in voting', description: 'Observer documented a temporary pause in the voting process. Process reportedly resumed; details pending confirmation.' },
  { category: 'pu_interruption', title: 'Weather-related relocation within premises', description: 'Observer recorded that the voting point was moved within the premises due to rainfall.' },
  { category: 'other', title: 'Crowd management observation', description: 'Observer noted large queues and recommended additional crowd-management support. Administrative observation only.' },
  { category: 'other', title: 'Observer access clarification', description: 'Observer documented a request for clarification on accreditation of observers at the polling unit.' },
];

const OBSERVATIONS = [
  'Process observed to be orderly. Officials present and materials displayed.',
  'Queue formed early; accreditation proceeding steadily.',
  'Officials arrived and set up; voting cubicle positioned appropriately.',
  'Moderate turnout observed at time of report.',
  'Polling unit layout clear; security personnel present.',
  'Accreditation proceeding; no administrative issues noted at time of report.',
];

async function reserve(name, n) {
  const c = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: n } }, { returnDocument: 'after', upsert: true });
  return c.seq - n + 1;
}

const pad = (n, w) => String(n).padStart(w, '0');

/** Ensures the 20 statutory LGAs exist (idempotent, never deletes). */
export async function ensureLgas() {
  for (const l of LAGOS_LGAS) {
    await LGA.updateOne(
      { name: l.name },
      { $setOnInsert: { name: l.name, code: l.code, state: 'Lagos', referencePoint: { ...l.referencePoint, source: 'approximate' }, dataSource: 'statutory' } },
      { upsert: true }
    );
  }
  return LGA.find().sort({ name: 1 }).lean();
}

/**
 * Removes demonstration data only. Statutory LGAs and any imported (non-demo)
 * wards, polling units, agents and users are preserved.
 */
export async function clearDemoData() {
  const demoUsers = await User.find({ isDemo: true }).select('_id').lean();
  const demoUserIds = demoUsers.map((u) => u._id);
  const demoReports = await FieldReport.find({ isDemo: true }).select('_id').lean();
  await Promise.all([
    VerificationRecord.deleteMany({ $or: [{ isDemo: true }, { report: { $in: demoReports.map((r) => r._id) } }] }),
    Notification.deleteMany({ user: { $in: demoUserIds } }),
    AuditLog.deleteMany({ $or: [{ actor: { $in: demoUserIds } }, { 'details.seeded': true }] }),
    SituationReport.deleteMany({ containsDemoData: true }),
  ]);
  const demoEvents = await ElectionEvent.find({ isDemo: true }).select('_id').lean();
  await Promise.all([
    FieldReport.deleteMany({ $or: [{ isDemo: true }, { electionEvent: { $in: demoEvents.map((e) => e._id) } }, { submittedBy: { $in: demoUserIds } }] }),
    Incident.deleteMany({ $or: [{ isDemo: true }, { electionEvent: { $in: demoEvents.map((e) => e._id) } }, { reportedBy: { $in: demoUserIds } }] }),
  ]);
  await Agent.deleteMany({ isDemo: true });
  await PollingUnit.deleteMany({ isDemo: true });
  await Ward.deleteMany({ isDemo: true });
  await ElectionEvent.deleteMany({ isDemo: true });
  await User.deleteMany({ isDemo: true });
  await Setting.deleteMany({ key: 'activeElectionEvent' });
}

export async function seedDemoData({ log = console.log } = {}) {
  const rand = rng(20261127);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const now = Date.now();
  const opening = now - 7 * 3600e3; // simulated operations window opened 7 hours ago

  const lgas = await ensureLgas();
  log(`[seed] ${lgas.length} statutory LGAs present`);

  /* -------- Election events -------- */
  const activeEvent = await ElectionEvent.create({
    name: 'Simulation Exercise — Election Day Monitoring Drill',
    type: 'Simulation',
    date: new Date(opening),
    status: 'active',
    isDefault: true,
    description: 'Demonstration election event with simulated records for platform presentation.',
    isDemo: true,
  });
  await ElectionEvent.create({
    name: 'Readiness Rehearsal — Field Reporting Test',
    type: 'Rehearsal',
    date: new Date(now - 21 * 86400e3),
    status: 'closed',
    description: 'Earlier demonstration rehearsal event (no operational data).',
    isDemo: true,
  });
  await Setting.findOneAndUpdate({ key: 'activeElectionEvent' }, { value: String(activeEvent._id) }, { upsert: true });

  /* -------- Demo wards & polling units -------- */
  const wardDocs = [];
  const wardsPerLga = { Alimosho: 6, Ikorodu: 5, Kosofe: 5, 'Eti-Osa': 5, Ikeja: 5, Surulere: 5 };
  for (const lga of lgas) {
    const n = wardsPerLga[lga.name] || 3 + Math.floor(rand() * 2);
    for (let w = 1; w <= n; w++) {
      wardDocs.push({ name: `${lga.name} Demo Ward ${pad(w, 2)}`, code: `DEMO-${lga.code}-W${pad(w, 2)}`, lga: lga._id, isDemo: true, dataSource: 'demonstration' });
    }
  }
  const wards = await Ward.insertMany(wardDocs);
  const lgaById = Object.fromEntries(lgas.map((l) => [String(l._id), l]));

  const puDocs = [];
  for (const ward of wards) {
    const lga = lgaById[String(ward.lga)];
    const wardNo = ward.code.split('-W')[1];
    const n = 4 + Math.floor(rand() * 4);
    for (let p = 1; p <= n; p++) {
      puDocs.push({
        name: `Demo Polling Unit ${pad(p, 2)}, ${lga.name} Ward ${wardNo}`,
        code: `DEMO-${lga.code}-W${wardNo}-PU${pad(p, 3)}`,
        ward: ward._id,
        lga: ward.lga,
        address: 'Demonstration record — no physical address',
        location: { verified: false },
        isDemo: true,
        dataSource: 'demonstration',
      });
    }
  }
  const pus = await PollingUnit.insertMany(puDocs);
  log(`[seed] ${wards.length} demonstration wards, ${pus.length} demonstration polling units`);

  /* -------- Field agents -------- */
  const agentDocs = [];
  let obsNo = 0;
  for (const pu of pus) {
    if (rand() < 0.06) continue; // a few polling units without an assigned observer
    obsNo++;
    const lga = lgaById[String(pu.lga)];
    agentDocs.push({
      fullName: `${pick(FIRST)} ${pick(LAST)}`,
      agentRef: `DEMO-OBS-${lga.code}-${pad(obsNo, 4)}`,
      type: 'observer',
      lga: pu.lga,
      ward: pu.ward,
      pollingUnit: pu._id,
      phone: `+234 800 000 ${pad(obsNo, 4)}`,
      email: `observer${pad(obsNo, 4)}@demo.situationroom.ng`,
      status: rand() < 0.97 ? 'active' : 'inactive',
      isDemo: true,
    });
  }
  let supNo = 0;
  for (const ward of wards) {
    supNo++;
    const lga = lgaById[String(ward.lga)];
    agentDocs.push({
      fullName: `${pick(FIRST)} ${pick(LAST)}`,
      agentRef: `DEMO-SUP-${lga.code}-${pad(supNo, 3)}`,
      type: 'supervisor',
      lga: ward.lga,
      ward: ward._id,
      phone: `+234 800 100 ${pad(supNo, 4)}`,
      status: 'active',
      isDemo: true,
    });
  }
  const agents = await Agent.insertMany(agentDocs);
  const supervisorsByWard = Object.fromEntries(agents.filter((a) => a.type === 'supervisor').map((a) => [String(a.ward), a._id]));
  await Agent.bulkWrite(
    agents.filter((a) => a.type === 'observer').map((a) => ({ updateOne: { filter: { _id: a._id }, update: { supervisor: supervisorsByWard[String(a.ward)] } } }))
  );

  /* -------- Demo user accounts -------- */
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, env.BCRYPT_SALT_ROUNDS);
  const lgaByCode = Object.fromEntries(lgas.map((l) => [l.code, l]));
  const users = {};
  let demoObserverAgent = null;
  for (const acc of DEMO_ACCOUNTS) {
    const doc = { name: acc.name, email: acc.email, role: acc.role, passwordHash, isDemo: true, status: 'active' };
    if (acc.lgaCode) {
      const lga = lgaByCode[acc.lgaCode];
      doc.assignedLga = lga._id;
      if (acc.wardIndex) {
        const ward = wards.find((w) => w.code === `DEMO-${acc.lgaCode}-W${pad(acc.wardIndex, 2)}`);
        doc.assignedWard = ward._id;
        if (acc.puIndex) {
          const pu = pus.find((p) => p.code === `DEMO-${acc.lgaCode}-W${pad(acc.wardIndex, 2)}-PU${pad(acc.puIndex, 3)}`);
          // The demo observer gets a dedicated agent record so the live demonstration starts with no report.
          demoObserverAgent = await Agent.findOneAndUpdate(
            { pollingUnit: pu._id, type: 'observer' },
            { fullName: 'Demo Field Observer', agentRef: 'DEMO-OBS-IKJ-LIVE', status: 'active', checkIns: [] },
            { returnDocument: 'after' }
          );
          if (!demoObserverAgent) {
            demoObserverAgent = await Agent.create({ fullName: 'Demo Field Observer', agentRef: 'DEMO-OBS-IKJ-LIVE', type: 'observer', lga: pu.lga, ward: pu.ward, pollingUnit: pu._id, status: 'active', isDemo: true });
          }
          doc.agent = demoObserverAgent._id;
        }
      }
    }
    users[acc.role] = await User.create(doc);
    if (doc.agent) await Agent.updateOne({ _id: doc.agent }, { user: users[acc.role]._id });
  }
  // Inactive system account to which simulated (login-less) observer submissions are attributed.
  const simUser = await User.create({
    name: 'Simulated Field Observers (system)', email: 'simulation@demo.situationroom.ng', role: 'field_observer',
    passwordHash, status: 'inactive', isDemo: true,
  });
  log(`[seed] ${agents.length} demonstration agents, ${DEMO_ACCOUNTS.length} demo user accounts`);

  /* -------- Check-ins -------- */
  const observers = (await Agent.find({ isDemo: true, type: 'observer', status: 'active' }).lean()).filter(
    (a) => String(a._id) !== String(demoObserverAgent?._id)
  );
  const checkInOps = [];
  const checkedIn = new Map();
  for (const a of observers) {
    if (rand() < 0.84) {
      const at = new Date(opening + rand() * 2.2 * 3600e3);
      checkedIn.set(String(a._id), at);
      checkInOps.push({ updateOne: { filter: { _id: a._id }, update: { $push: { checkIns: { electionEvent: activeEvent._id, at } }, lastActivityAt: at } } });
    }
  }
  if (checkInOps.length) await Agent.bulkWrite(checkInOps);

  /* -------- Field reports -------- */
  const verifier = users.verification_officer;
  const reporters = observers.filter((a) => checkedIn.has(String(a._id)) && rand() < 0.74);
  const reportStart = await reserve('fieldReport', reporters.length);
  const year = new Date().getFullYear();
  const reportDocs = [];
  const verificationDocs = [];
  const auditDocs = [];
  const commence = ['commenced_on_time', 'commenced_on_time', 'commenced_on_time', 'commenced_late', 'not_commenced'];
  const materials = ['complete', 'complete', 'complete', 'partial', 'not_available'];
  reporters.forEach((a, i) => {
    const ci = checkedIn.get(String(a._id)).getTime();
    // Submissions skew towards mid-window, never in the future.
    const submittedAt = new Date(Math.min(now - 3 * 60e3, ci + (0.6 + rand() * 4.2) * 3600e3));
    const arrivalTime = new Date(ci + rand() * 20 * 60e3);
    const roll = rand();
    let status = 'verified';
    if (submittedAt > now - 50 * 60e3) status = roll < 0.6 ? 'submitted' : roll < 0.85 ? 'awaiting_review' : 'under_verification';
    else if (roll < 0.62) status = 'verified';
    else if (roll < 0.8) status = 'submitted';
    else if (roll < 0.88) status = 'awaiting_review';
    else if (roll < 0.94) status = 'under_verification';
    else status = 'rejected';
    const content = {
      arrivalTime,
      accreditationStatus: pick(commence),
      votingStatus: pick(commence),
      materialsStatus: pick(materials),
      materialsNotes: '',
      observations: pick(OBSERVATIONS),
      comments: 'Simulated demonstration report.',
    };
    if (content.accreditationStatus === 'not_commenced') content.votingStatus = 'not_commenced';
    const doc = {
      reference: `FR-${year}-${pad(reportStart + i, 6)}`,
      electionEvent: activeEvent._id,
      pollingUnit: a.pollingUnit,
      ward: a.ward,
      lga: a.lga,
      observer: a._id,
      submittedBy: simUser._id, // simulated observers have no logins; attributed via observer ref
      ...content,
      status,
      isFinal: true,
      submittedAt,
      original: { ...content },
      isDemo: true,
      createdAt: submittedAt,
      updatedAt: submittedAt,
    };
    if (['verified', 'rejected', 'under_verification'].includes(status)) {
      const startedAt = new Date(Math.min(now - 60e3, submittedAt.getTime() + (5 + rand() * 30) * 60e3));
      doc.verification = { reviewer: verifier._id, startedAt };
      if (status !== 'under_verification') {
        const decidedAt = new Date(Math.min(now - 30e3, startedAt.getTime() + (3 + rand() * 15) * 60e3));
        doc.verification.decidedAt = decidedAt;
        doc.verification.notes = status === 'verified' ? 'Consistent with observer assignment and check-in record.' : 'Submitted details inconsistent with check-in record; observer asked to amend.';
        doc.updatedAt = decidedAt;
      }
    }
    reportDocs.push(doc);
  });
  // A few reports carry recorded amendments to demonstrate the correction trail.
  for (const d of reportDocs.filter((r) => r.status === 'awaiting_review').slice(0, 4)) {
    const from = d.materialsStatus;
    const to = from === 'complete' ? 'partial' : 'complete';
    d.materialsStatus = to;
    d.amendments = [{ by: simUser._id, byName: 'Simulated observer', at: new Date(d.submittedAt.getTime() + 20 * 60e3), reason: 'Materials count corrected after recount by observer.', changes: [{ field: 'materialsStatus', from, to }] }];
  }
  const reports = await FieldReport.insertMany(reportDocs, { timestamps: false });
  for (const r of reports) {
    auditDocs.push({ actorName: `Observer ${r.reference}`, actorRole: 'field_observer', action: 'report.submitted', entityType: 'FieldReport', entityId: String(r._id), entityRef: r.reference, lga: r.lga, ward: r.ward, details: { seeded: true }, createdAt: r.submittedAt });
    if (r.verification?.startedAt) {
      verificationDocs.push({ report: r._id, reviewer: verifier._id, reviewerName: verifier.name, action: 'start_review', fromStatus: 'submitted', toStatus: 'under_verification', notes: 'Verification started', isDemo: true, createdAt: r.verification.startedAt, updatedAt: r.verification.startedAt });
    }
    if (r.verification?.decidedAt) {
      verificationDocs.push({
        report: r._id, reviewer: verifier._id, reviewerName: verifier.name, action: r.status === 'verified' ? 'verify' : 'reject',
        fromStatus: 'under_verification', toStatus: r.status, notes: r.verification.notes,
        checks: { pollingUnitMatches: true, observerAssigned: true, timestampsConsistent: r.status === 'verified', corroborated: false },
        isDemo: true, createdAt: r.verification.decidedAt, updatedAt: r.verification.decidedAt,
      });
      auditDocs.push({ actor: verifier._id, actorName: verifier.name, actorRole: verifier.role, action: r.status === 'verified' ? 'verification.verify' : 'verification.reject', entityType: 'FieldReport', entityId: String(r._id), entityRef: r.reference, lga: r.lga, ward: r.ward, details: { seeded: true }, createdAt: r.verification.decidedAt });
    }
  }
  await VerificationRecord.insertMany(verificationDocs, { timestamps: false });

  // A handful of unsent drafts.
  const draftAgents = observers.filter((a) => !reporters.includes(a)).slice(0, 6);
  const draftStart = await reserve('fieldReport', draftAgents.length);
  await FieldReport.insertMany(
    draftAgents.map((a, i) => ({
      reference: `FR-${year}-${pad(draftStart + i, 6)}`, electionEvent: activeEvent._id, pollingUnit: a.pollingUnit, ward: a.ward, lga: a.lga, observer: a._id,
      submittedBy: simUser._id, arrivalTime: new Date(now - 2 * 3600e3), status: 'draft', isFinal: false, isDemo: true,
    }))
  );
  log(`[seed] ${reports.length} simulated field reports, ${verificationDocs.length} verification records`);

  /* -------- Incidents -------- */
  const lgaCoord = users.lga_coordinator;
  const wardCoord = users.ward_coordinator;
  const stateAdmin = users.state_admin;
  const incidentCount = 38;
  const incStart = await reserve('incident', incidentCount);
  const incidentDocs = [];
  // The live-demo observer's polling unit is kept clean so the presentation starts from "no report".
  const livePu = String(demoObserverAgent?.pollingUnit || '');
  const incidentPus = pus.filter((p) => String(p._id) !== livePu);
  const ikejaPus = incidentPus.filter((p) => String(p.lga) === String(lgaCoord.assignedLga));
  for (let i = 0; i < incidentCount; i++) {
    const t = pick(INCIDENT_TEMPLATES);
    // Bias some incidents into Ikeja so the LGA coordinator demo account has assigned work.
    const pu = i < 7 ? ikejaPus[(i * 3) % ikejaPus.length] : pick(incidentPus);
    const createdAt = new Date(opening + (0.8 + rand() * 5.8) * 3600e3);
    const roll = rand();
    let status = roll < 0.3 ? 'open' : roll < 0.45 ? 'under_review' : roll < 0.65 ? 'assigned' : roll < 0.88 ? 'resolved' : 'closed';
    const priority = rand() < 0.1 ? 'critical' : rand() < 0.3 ? 'high' : rand() < 0.75 ? 'medium' : 'low';
    let supervisor = null;
    if (status !== 'open' && status !== 'under_review') {
      supervisor = String(pu.lga) === String(lgaCoord.assignedLga) ? (String(pu.ward) === String(wardCoord.assignedWard) ? wardCoord : lgaCoord) : stateAdmin;
    }
    if (i < 3) {
      status = 'assigned';
      supervisor = lgaCoord;
    }
    const history = [{ at: createdAt, by: stateAdmin._id, byName: 'Simulated field observer', action: 'created', to: 'open', note: 'Incident documented' }];
    let resolvedAt = null;
    let resolutionNotes;
    if (supervisor) history.push({ at: new Date(createdAt.getTime() + 10 * 60e3), by: stateAdmin._id, byName: stateAdmin.name, action: 'assigned', from: 'open', to: 'assigned', note: `Assigned to ${supervisor.name}` });
    if (status === 'under_review') history.push({ at: new Date(createdAt.getTime() + 8 * 60e3), by: stateAdmin._id, byName: stateAdmin.name, action: 'status_changed', from: 'open', to: 'under_review' });
    if (['resolved', 'closed'].includes(status)) {
      resolvedAt = new Date(Math.min(now - 60e3, createdAt.getTime() + (20 + rand() * 90) * 60e3));
      resolutionNotes = 'Supervising coordinator confirmed the matter was addressed by polling officials. Simulated resolution.';
      history.push({ at: resolvedAt, by: supervisor._id, byName: supervisor.name, action: 'status_changed', from: 'assigned', to: 'resolved', note: resolutionNotes });
      if (status === 'closed') history.push({ at: new Date(resolvedAt.getTime() + 5 * 60e3), by: stateAdmin._id, byName: stateAdmin.name, action: 'status_changed', from: 'resolved', to: 'closed' });
    }
    incidentDocs.push({
      reference: `INC-${year}-${pad(incStart + i, 5)}`,
      electionEvent: activeEvent._id,
      pollingUnit: pu._id, ward: pu.ward, lga: pu.lga,
      category: t.category, title: t.title, description: t.description, priority,
      reportedBy: simUser._id,
      assignedSupervisor: supervisor?._id || null,
      status,
      confirmation: ['resolved', 'closed'].includes(status) && rand() < 0.6 ? 'confirmed' : 'unconfirmed',
      resolutionNotes, resolvedAt, history, isDemo: true,
      createdAt, updatedAt: resolvedAt || createdAt,
    });
  }
  const incidents = await Incident.insertMany(incidentDocs, { timestamps: false });
  for (const inc of incidents) {
    auditDocs.push({ actorName: 'Simulated field observer', actorRole: 'field_observer', action: 'incident.created', entityType: 'Incident', entityId: String(inc._id), entityRef: inc.reference, lga: inc.lga, ward: inc.ward, details: { seeded: true }, createdAt: inc.createdAt });
  }
  auditDocs.push({ actorName: 'System', actorRole: 'system', action: 'system.demo_seeded', entityType: 'System', entityRef: 'Demonstration dataset', details: { seeded: true }, createdAt: new Date() });
  await AuditLog.insertMany(auditDocs, { timestamps: false });

  /* -------- Notifications for demo accounts -------- */
  const notes = [];
  for (const inc of incidents.filter((x) => String(x.assignedSupervisor) === String(lgaCoord._id)).slice(0, 4)) {
    notes.push({ user: lgaCoord._id, type: 'incident.assigned', title: `Incident ${inc.reference} assigned to you`, message: inc.title, link: `/incidents/${inc._id}`, read: false });
  }
  notes.push({ user: verifier._id, type: 'report.submitted', title: 'Verification queue active', message: 'Simulated reports are awaiting verification.', link: '/verification', read: false });
  await Notification.insertMany(notes);
  log(`[seed] ${incidents.length} simulated incidents`);

  return {
    lgas: lgas.length, wards: wards.length, pollingUnits: pus.length, agents: agents.length,
    reports: reports.length, incidents: incidents.length, users: DEMO_ACCOUNTS.length,
  };
}

export async function resetDemoData(opts) {
  await clearDemoData();
  return seedDemoData(opts);
}
