import { PollingUnit, Ward, LGA, Agent } from '../models/index.js';
import { scopeFilter } from '../middleware/scope.js';
import { resolveEvent, isOid } from '../services/stats.js';
import { renderReportSheets } from '../services/reportSheets.js';
import { audit } from '../services/audit.js';
import { ROLES } from '../config/roles.js';
import env from '../config/env.js';
import { badRequest, forbidden } from '../utils/http.js';

const MAX_SHEETS = 600;

/**
 * GET /print/report-sheets?ward=&lga=&blank=1
 * Pre-filled monitor report sheets, one page per polling unit, scoped to the user's area.
 * Field observers receive the sheet for their assigned polling unit only.
 */
export async function reportSheets(req, res) {
  const event = await resolveEvent(req.query.event);
  let units = [];
  let label = 'blank';

  if (req.query.blank !== '1') {
    const filter = {};
    if (req.user.role === ROLES.FIELD_OBSERVER) {
      const agent = req.user.agent ? await Agent.findById(req.user.agent).lean() : null;
      if (!agent?.pollingUnit) throw forbidden('No polling unit is assigned to your account');
      filter._id = agent.pollingUnit;
      label = 'my-polling-unit';
    } else {
      Object.assign(filter, scopeFilter(req.user));
      if (req.query.ward) {
        if (!isOid(req.query.ward)) throw badRequest('Invalid ward id');
        if (filter.ward && String(filter.ward) !== req.query.ward) throw forbidden('Ward is outside your authorised area');
        const ward = await Ward.findById(req.query.ward).lean();
        if (!ward) throw badRequest('Ward not found');
        if (filter.lga && String(filter.lga) !== String(ward.lga)) throw forbidden('Ward is outside your authorised LGA');
        filter.ward = ward._id;
        label = ward.code;
      } else if (req.query.lga) {
        if (!isOid(req.query.lga)) throw badRequest('Invalid LGA id');
        if (filter.lga && String(filter.lga) !== req.query.lga) throw forbidden('LGA is outside your authorised area');
        const lga = await LGA.findById(req.query.lga).lean();
        if (!lga) throw badRequest('LGA not found');
        filter.lga = lga._id;
        label = lga.name.replace(/\s+/g, '-');
      } else if (!filter.lga && !filter.ward) {
        label = 'lagos-state';
      }
    }
    units = await PollingUnit.find(filter).populate('ward', 'name').populate('lga', 'name').sort({ code: 1 }).limit(MAX_SHEETS + 1).lean();
    if (units.length > MAX_SHEETS) throw badRequest(`Too many polling units (${units.length}+). Print by LGA or ward instead.`);
  }

  await audit(req, 'export.report_sheets', { entityType: 'PollingUnit', details: { label, sheets: units.length || 1 } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.inline ? 'inline' : 'attachment'}; filename="monitor-report-sheets-${label}.pdf"`);
  renderReportSheets(
    res,
    units.map((u) => ({ code: u.code, name: u.name, ward: u.ward?.name, lga: u.lga?.name })),
    { eventName: event.name, demo: env.DEMO_MODE }
  );
}
