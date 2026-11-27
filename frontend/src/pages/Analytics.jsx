import { useState } from 'react';
import { BarChart3, Download, FileDown, Filter, Radio, ShieldCheck, AlertTriangle, UserCheck, Clock, Map as MapIcon, Hourglass, ClipboardList } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Spinner, Kpi, Table, Button, Field, Input, Select, ProgressBar, Notice } from '../components/ui';
import { CoverageBars, ReportsOverTime, Donut, SimpleBars, CheckInLine, PALETTE } from '../components/charts';
import { fmtNum, fmtPct, INCIDENT_CATEGORY, INCIDENT_STATUS, PRIORITY, BVAS, TRANSMISSION, SMOOTHNESS } from '../utils/format';

export default function Analytics() {
  const { eventId, meta } = useApp();
  const { user } = useAuth();
  const lgas = useLgaOptions();
  const [draft, setDraft] = useState({ from: '', to: '', lga: '' });
  const [applied, setApplied] = useState({ from: '', to: '', lga: '' });
  const { run, pending } = useAction();

  const params = {
    event: eventId,
    from: applied.from ? new Date(applied.from).toISOString() : undefined,
    to: applied.to ? new Date(applied.to).toISOString() : undefined,
    lga: applied.lga || undefined,
  };
  const { data, error, reload } = useApi('/analytics', params, { refreshOn: ['stats:changed'], enabled: !!eventId });

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Spinner label="Running analytics queries…" />;
  const s = data.stats;
  const inc = data.incidents;
  const scoped = user.role === 'lga_coordinator' || user.role === 'ward_coordinator';

  const verification = [
    { name: 'Verified', value: s.reportsVerified, color: PALETTE.green },
    { name: 'Awaiting / under review', value: s.reportsAwaiting, color: PALETTE.gold },
    { name: 'Rejected', value: s.reportsRejected, color: PALETTE.red },
  ];
  const incByCat = inc.byCategory.map((c) => ({ name: INCIDENT_CATEGORY[c._id], Open: c.open, Resolved: c.resolved }));
  const incByStatus = Object.entries(INCIDENT_STATUS).map(([k, v], i) => ({ name: v.label, value: inc.byStatus[k] || 0, color: [PALETTE.red, PALETTE.gold, PALETTE.blue, PALETTE.green, PALETTE.slate][i] }));
  const incByPriority = Object.entries(PRIORITY).map(([k, v]) => ({ name: v.label, Incidents: inc.byPriority[k] || 0 }));

  const exportCsv = (dataset) => run(() => api.download('/analytics/export.csv', { ...params, dataset }, `${dataset}.csv`));

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="Analytics and Insights"
        subtitle="Operational analytics computed directly from database queries for the selected election event."
        actions={
          <>
            <Button variant="secondary" icon={Download} loading={pending} onClick={() => exportCsv('lga')}>CSV: by LGA</Button>
            <Button icon={FileDown} loading={pending} onClick={() => run(() => api.download('/analytics/export.pdf', params, 'analytics.pdf'))}>Export PDF</Button>
          </>
        }
      />

      <Card className="mb-5" bodyClass="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Filter className="mb-2.5 h-4 w-4 text-muted" />
          <Field label="From"><Input type="datetime-local" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></Field>
          <Field label="To"><Input type="datetime-local" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></Field>
          {!scoped && (
            <Field label="Ward breakdown for LGA">
              <Select value={draft.lga} onChange={(e) => setDraft({ ...draft, lga: e.target.value })} placeholder="Select an LGA…" options={lgas} className="w-52" />
            </Field>
          )}
          <Button onClick={() => setApplied(draft)}>Apply filters</Button>
          <Button variant="ghost" onClick={() => { setDraft({ from: '', to: '', lga: '' }); setApplied({ from: '', to: '', lga: '' }); }}>Reset</Button>
          {(applied.from || applied.to) && <span className="mb-2 text-xs text-muted">Date filter applies to report submission and incident times.</span>}
        </div>
      </Card>

      {meta?.demoMode && <Notice className="mb-5" title="Demonstration data">Analytics are computed from simulated demonstration records.</Notice>}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Kpi label="Coverage" value={fmtPct(s.coveragePct)} icon={Radio} sub={`${fmtNum(s.pusReporting)}/${fmtNum(s.pollingUnits)} PUs`} />
        <Kpi label="Reports" value={fmtNum(s.reportsReceived)} icon={BarChart3} />
        <Kpi label="Verified" value={fmtNum(s.reportsVerified)} icon={ShieldCheck} />
        <Kpi label="Outstanding reports" value={fmtNum(data.outstandingReports)} icon={Hourglass} tone="gold" sub="Awaiting verification" />
        <Kpi label="PUs not reporting" value={fmtNum(s.pusNotReporting)} tone="slate" icon={MapIcon} />
        <Kpi label="Check-in rate" value={fmtPct(data.checkins.checkInPct)} icon={UserCheck} />
        <Kpi label="Incidents" value={fmtNum(s.openIncidents + s.resolvedIncidents)} icon={AlertTriangle} tone="red" sub={`${fmtNum(s.openIncidents)} open`} />
        <Kpi label="Avg. resolution" value={inc.avgResolutionMinutes != null ? `${inc.avgResolutionMinutes}m` : '—'} icon={Clock} tone="slate" sub={`${fmtNum(inc.resolvedCount)} resolved`} />
      </div>

      <MonitorSheetFindings m={data.monitorSheet} />

      <div className="mb-5 grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Card title="Reporting coverage by LGA" icon={Radio} actions={<Button size="sm" variant="ghost" icon={Download} onClick={() => exportCsv('lga')}>CSV</Button>}>
          <CoverageBars rows={data.byLga} height={Math.max(260, data.byLga.length * 22 + 60)} />
        </Card>
        <div className="grid gap-5">
          <Card title="Reports received over time" icon={Clock} actions={<Button size="sm" variant="ghost" icon={Download} onClick={() => exportCsv('timeline')}>CSV</Button>}>
            <ReportsOverTime series={data.overTime.series} unit={data.overTime.unit} height={240} />
          </Card>
          <Card title="Verification progress" icon={ShieldCheck}>
            <Donut data={verification} height={160} centerLabel="Reports" />
          </Card>
        </div>
      </div>

      {data.byWard.length > 0 && (
        <Card title="Reporting coverage by ward" icon={MapIcon} subtitle={applied.lga ? lgas.find((l) => l.value === applied.lga)?.label : 'Your authorised area'} className="mb-5" bodyClass="p-0" actions={<Button size="sm" variant="ghost" icon={Download} onClick={() => exportCsv('ward')}>CSV</Button>}>
          <Table
            dense
            rows={data.byWard}
            columns={[
              { label: 'Ward', render: (w) => <span className="font-medium text-ink">{w.name}</span> },
              { label: 'PUs', key: 'pollingUnits', align: 'right' },
              { label: 'Reporting', key: 'reporting', align: 'right' },
              { label: 'Not reporting', key: 'notReporting', align: 'right' },
              { label: 'Coverage', render: (w) => <div className="flex w-32 items-center gap-2"><ProgressBar value={w.coveragePct} /><span className="w-11 text-right text-xs tabular">{fmtPct(w.coveragePct)}</span></div> },
              { label: 'Verified', key: 'verified', align: 'right' },
              { label: 'Awaiting', key: 'awaiting', align: 'right' },
              { label: 'Open inc.', key: 'openIncidents', align: 'right' },
              { label: 'Check-in', render: (w) => `${w.checkedIn}/${w.agents}`, align: 'right' },
            ]}
          />
        </Card>
      )}

      <div className="mb-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Agent check-in statistics" icon={UserCheck} subtitle={`${fmtNum(data.checkins.checkedIn)} of ${fmtNum(data.checkins.registered)} checked in · ${fmtNum(data.checkins.inactive)} inactive`}>
          <CheckInLine timeline={data.checkins.timeline} height={220} />
        </Card>
        <Card title="Incident distribution" icon={AlertTriangle} actions={<Button size="sm" variant="ghost" icon={Download} onClick={() => exportCsv('incidents')}>CSV</Button>}>
          <SimpleBars data={incByCat} layout="vertical" stacked bars={[{ key: 'Open', color: PALETTE.orange }, { key: 'Resolved', color: PALETTE.green }]} height={240} />
        </Card>
        <Card title="Incident resolution status" icon={AlertTriangle}>
          <Donut data={incByStatus} height={160} centerLabel="Incidents" />
          <div className="mt-4">
            <SimpleBars data={incByPriority} bars={[{ key: 'Incidents', color: PALETTE.orange }]} height={120} />
          </div>
        </Card>
      </div>

      <Card title="Polling-unit reporting statistics by LGA" icon={BarChart3} bodyClass="p-0">
        <Table
          dense
          rows={data.byLga}
          columns={[
            { label: 'LGA', render: (r) => <span className="font-semibold text-ink">{r.name}</span> },
            { label: 'PUs', key: 'pollingUnits', align: 'right' },
            { label: 'Reporting', key: 'reporting', align: 'right' },
            { label: 'Outstanding', key: 'notReporting', align: 'right' },
            { label: 'Coverage', align: 'right', render: (r) => fmtPct(r.coveragePct) },
            { label: 'Reports', key: 'reports', align: 'right' },
            { label: 'Verified', key: 'verified', align: 'right' },
            { label: 'Awaiting', key: 'awaiting', align: 'right' },
            { label: 'Rejected', key: 'rejected', align: 'right' },
            { label: 'Incidents', key: 'incidents', align: 'right' },
            { label: 'Open', key: 'openIncidents', align: 'right' },
          ]}
        />
      </Card>
    </div>
  );
}

const TONES = {
  bvas: { good: PALETTE.green, fair: PALETTE.gold, poor: PALETTE.red, not_observed: PALETTE.slate },
  transmission: { successful: PALETTE.green, delayed: PALETTE.gold, failed: PALETTE.red, not_observed: PALETTE.slate },
  smooth: { very_smooth: PALETTE.green, smooth: PALETTE.greenLight, some_difficulties: PALETTE.gold, not_smooth: PALETTE.red },
};
const toData = (counts = {}, labels, tones) => Object.entries(labels).map(([k, name]) => ({ name, value: counts[k] || 0, color: tones[k] })).filter((d) => d.value > 0);

/** Aggregated answers from the Polling Units Monitor's Report Sheet. */
function MonitorSheetFindings({ m }) {
  if (!m) return null;
  const agentTotal = (m.apcAgentPresent.yes || 0) + (m.apcAgentPresent.no || 0);
  return (
    <Card title="Monitor report sheet findings" icon={ClipboardList} subtitle={`From ${fmtNum(m.sheetReports)} report sheet(s) submitted — accreditation and voting`} className="mb-5">
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="APC party agent present" value={agentTotal ? fmtPct(((m.apcAgentPresent.yes || 0) / agentTotal) * 100) : '—'} sub={`${fmtNum(m.apcAgentPresent.yes || 0)} of ${fmtNum(agentTotal)} polling units`} />
        <Kpi label="Voters present (total)" value={fmtNum(m.votersPresent)} tone="blue" />
        <Kpi label="INEC officials recorded" value={fmtNum(m.inecOfficials)} tone="slate" />
        <Kpi label="Reports noting challenges" value={fmtNum(m.reportsWithChallenges)} tone="gold" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">BVAS performance</div>
          <Donut data={toData(m.bvasPerformance, BVAS, TONES.bvas)} height={150} centerLabel="Reports" />
        </div>
        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Transmission</div>
          <Donut data={toData(m.transmission, TRANSMISSION, TONES.transmission)} height={150} centerLabel="Reports" />
        </div>
        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Voting — how smooth</div>
          <Donut data={toData(m.votingSmoothness, SMOOTHNESS, TONES.smooth)} height={150} centerLabel="Reports" />
        </div>
      </div>
    </Card>
  );
}
