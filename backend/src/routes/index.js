import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { authenticate, requirePermission as perm } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler as h } from '../utils/http.js';
import * as S from '../validators/schemas.js';
import * as auth from '../controllers/authController.js';
import * as meta from '../controllers/metaController.js';
import * as geo from '../controllers/geoController.js';
import * as agents from '../controllers/agentController.js';
import * as reports from '../controllers/reportController.js';
import * as verification from '../controllers/verificationController.js';
import * as incidents from '../controllers/incidentController.js';
import * as dash from '../controllers/dashboardController.js';
import * as sitreps from '../controllers/sitrepController.js';
import * as users from '../controllers/userController.js';
import * as imports from '../controllers/importController.js';
import * as admin from '../controllers/adminController.js';
import * as print from '../controllers/printController.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  // Brute-force protection: only failed sign-ins count towards the limit.
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many failed sign-in attempts. Try again in 15 minutes.' } },
});

/* ------------------------------ Public ------------------------------ */
router.get('/health', h(meta.health));
router.post('/auth/login', loginLimiter, validate(S.loginSchema), h(auth.login));
router.get('/auth/demo-accounts', h(auth.demoAccounts));

/* --------------------------- Authenticated --------------------------- */
router.use(authenticate);

router.get('/auth/me', h(auth.me));
router.put('/auth/password', validate(S.changePasswordSchema), h(auth.changePassword));
router.get('/meta', h(meta.meta));

router.get('/notifications', h(meta.listNotifications));
router.post('/notifications/read-all', h(meta.markAllNotificationsRead));
router.patch('/notifications/:id/read', h(meta.markNotificationRead));

// Election events & settings
router.post('/events', perm('events:manage'), validate(S.eventSchema), h(meta.createEvent));
router.patch('/events/:id', perm('events:manage'), validate(S.eventSchema.partial()), h(meta.updateEvent));
router.get('/settings', perm('settings:view'), h(meta.getSettings));
router.put('/settings', perm('settings:manage'), validate(S.settingsSchema), h(meta.updateSettings));

// Executive overview & analytics
router.get('/dashboard/overview', perm('dashboard:view'), h(dash.overview));
router.get('/analytics', perm('analytics:view'), h(dash.analytics));
router.get('/analytics/export.csv', perm('analytics:view'), h(dash.analyticsCsv));
router.get('/analytics/export.pdf', perm('analytics:view'), h(dash.analyticsPdf));
router.get('/map', perm('dashboard:view'), h(geo.mapData));

// Geography
router.get('/lgas', perm('dashboard:view'), h(geo.listLgas));
router.get('/lgas/:id', perm('dashboard:view'), h(geo.getLga));
router.patch('/lgas/:id', perm('geo:manage'), validate(S.lgaUpdateSchema), h(geo.updateLga));
router.get('/wards', perm('geo:view'), h(geo.listWards));
router.get('/wards/:id', perm('dashboard:view'), h(geo.wardDetail));
router.post('/wards', perm('geo:manage'), validate(S.wardSchema), h(geo.createWard));
router.patch('/wards/:id', perm('geo:manage'), validate(S.wardSchema.partial()), h(geo.updateWard));
router.delete('/wards/:id', perm('geo:manage'), h(geo.deleteWard));
router.get('/polling-units', perm('dashboard:view'), h(geo.listPollingUnits));
router.get('/polling-units/export.csv', perm('dashboard:view'), h(geo.exportPollingUnits));
router.get('/polling-units/:id', perm('geo:view'), h(geo.getPollingUnit));
router.post('/polling-units', perm('geo:manage'), validate(S.pollingUnitSchema), h(geo.createPollingUnit));
router.patch('/polling-units/:id', perm('geo:manage'), validate(S.pollingUnitSchema.partial()), h(geo.updatePollingUnit));
router.delete('/polling-units/:id', perm('geo:manage'), h(geo.deletePollingUnit));

// Field agents
router.get('/agents', perm('agents:view'), h(agents.listAgents));
router.get('/agents/export.csv', perm('agents:view'), h(agents.exportAgents));
router.get('/agents/:id', perm('agents:view'), h(agents.getAgent));
router.post('/agents', perm('agents:manage'), validate(S.agentSchema), h(agents.createAgent));
router.patch('/agents/:id', perm('agents:manage'), validate(S.agentUpdateSchema), h(agents.updateAgent));
router.patch('/agents/:id/status', perm('agents:manage'), validate(S.statusSchema), h(agents.setAgentStatus));

// Field observer self-service
router.get('/observer/me', perm('reports:own'), h(agents.observerProfile));
router.post('/observer/checkin', perm('reports:own'), h(agents.observerCheckIn));

// Field reports
router.get('/reports', perm('reports:view', 'reports:own'), h(reports.listReports));
router.get('/reports/export.csv', perm('reports:view'), h(reports.exportReports));
router.get('/reports/:id', perm('reports:view', 'reports:own'), h(reports.getReport));
router.post('/reports', perm('reports:submit'), validate(S.reportSchema), h(reports.createReport));
router.patch('/reports/:id', perm('reports:submit'), validate(S.reportUpdateSchema), h(reports.updateDraft));
router.post('/reports/:id/amendments', perm('reports:amend'), validate(S.amendSchema), h(reports.amendReport));

// Verification centre
router.get('/verification/queue', perm('reports:verify'), h(verification.queue));
router.get('/verification/reports/:id', perm('reports:verify'), h(verification.workspace));
router.post('/verification/reports/:id/start', perm('reports:verify'), h(verification.startReview));
router.post('/verification/reports/:id/notes', perm('reports:verify'), validate(S.verificationNoteSchema), h(verification.addNote));
router.post('/verification/reports/:id/decision', perm('reports:verify'), validate(S.verificationDecisionSchema), h(verification.decide));

// Incidents
router.get('/incidents', perm('incidents:view'), h(incidents.listIncidents));
router.get('/incidents/export.csv', perm('reports:view'), h(incidents.exportIncidents));
router.get('/incidents/supervisors', perm('incidents:assign'), h(incidents.supervisorsForPu));
router.get('/incidents/:id', perm('incidents:view'), h(incidents.getIncident));
router.post('/incidents', perm('incidents:create'), validate(S.incidentSchema), h(incidents.createIncident));
router.patch('/incidents/:id/assign', perm('incidents:assign'), validate(S.incidentAssignSchema), h(incidents.assignIncident));
// Status/notes: permission checked in the controller (assigned supervisors may update their own incidents).
router.patch('/incidents/:id/status', perm('incidents:manage'), validate(S.incidentStatusSchema), h(incidents.updateIncidentStatus));
router.post('/incidents/:id/notes', perm('incidents:manage'), validate(S.incidentNoteSchema), h(incidents.addIncidentNote));

// Situation reports
router.get('/situation-reports', perm('sitreps:view'), h(sitreps.listSitreps));
router.post('/situation-reports', perm('sitreps:generate'), validate(S.sitrepSchema), h(sitreps.generateSitrep));
router.get('/situation-reports/:id', perm('sitreps:view'), h(sitreps.getSitrep));
router.get('/situation-reports/:id/pdf', perm('sitreps:view'), h(sitreps.sitrepPdf));
router.get('/situation-reports/:id/csv', perm('sitreps:view'), h(sitreps.sitrepCsv));

// Users & audit
router.get('/users', perm('users:view'), h(users.listUsers));
router.post('/users', perm('users:manage'), validate(S.userCreateSchema), h(users.createUser));
router.patch('/users/:id', perm('users:manage'), validate(S.userUpdateSchema), h(users.updateUser));
router.patch('/users/:id/status', perm('users:manage'), validate(S.statusSchema), h(users.setUserStatus));
router.post('/users/:id/reset-password', perm('users:manage'), validate(S.resetPasswordSchema), h(users.resetPassword));
router.get('/audit-logs', perm('audit:view'), h(dash.auditLogs));

// Imports & restricted membership register
router.get('/imports/:type/template', perm('geo:import', 'membership:import'), h(imports.template));
router.post('/imports/:type', perm('geo:import', 'membership:import'), upload.single('file'), h(imports.runImport));
router.get('/membership', perm('membership:view'), h(imports.listMembership));
router.get('/membership/:id', perm('membership:view'), h(imports.revealMembership));

// Printable monitor report sheets (scoped; observers get their own polling unit)
router.get('/print/report-sheets', perm('geo:view'), h(print.reportSheets));

// Demonstration environment
router.post('/admin/demo/reset', perm('demo:reset'), h(admin.resetDemo));

export default router;
