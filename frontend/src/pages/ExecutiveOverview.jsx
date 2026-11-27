import { Link } from 'react-router-dom';
import {
  Landmark, Map as MapIcon, Building2, Users, UserCheck, Radio, CircleOff, FileText, Hourglass, AlertTriangle, CheckCircle2,
  Clock, Database, Activity, ScrollText, RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../hooks/useApi';
import { Card, Kpi, PageHeader, StatusBadge, DemoTag, Mono, ErrorState, Spinner, ProgressBar, EmptyState, Notice, Button } from '../components/ui';
import { CoverageBars, ReportsOverTime, Donut, SimpleBars, PALETTE, SERIES } from '../components/charts';
import { ConnectionPill } from '../layouts/AppLayout';
import {
  fmtNum, fmtPct, fmtDateTime, timeAgo, REPORT_STATUS, INCIDENT_STATUS, PRIORITY, INCIDENT_CATEGORY, actionLabel, CONFIRMATION,
} from '../utils/format';

const LIVE_EVENTS = ['stats:changed', 'report:new', 'report:updated', 'incident:new', 'incident:updated', 'agent:checkin'];

export default function ExecutiveOverview() {
  const { eventId, feed, meta } = useApp();
  const { data, error, loading, reload, refreshedAt } = useApi('/dashboard/overview', { event: eventId }, { refreshOn: LIVE_EVENTS, enabled: !!eventId });

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Spinner label="Loading executive overview…" />;

  const s = data.stats;
  const statewide = data.coverage.groupBy === 'lga';
  const verificationData = [
    { name: 'Verified', value: s.reportsByStatus.verified || 0, color: PALETTE.green },
    { name: 'Submitted', value: s.reportsByStatus.submitted || 0, color: PALETTE.blue },
    { name: 'Awaiting review', value: s.reportsByStatus.awaiting_review || 0, color: PALETTE.gold },
    { name: 'Under verification', value: s.reportsByStatus.under_verification || 0, color: PALETTE.violet },
    { name: 'Rejected', value: s.reportsByStatus.rejected || 0, color: PALETTE.red },
  ];
  const incidentData = data.incidents.byCategory.map((c, i) => ({ name: INCIDENT_CATEGORY[c._id], value: c.total, color: SERIES[i % SERIES.length] }));
  const checkinData = [
    { name: 'Checked in', value: data.checkins.checkedIn, color: PALETTE.green },
    { name: 'Not yet checked in', value: data.checkins.notCheckedIn, color: '#dfe5e2' },
  ];
  const comparison = [...data.coverage.rows].sort((a, b) => b.reports - a.reports).slice(0, 12).map((r) => ({ name: r.name, Reports: r.reports, 'Open incidents': r.openIncidents, 'Agents checked in': r.checkedIn }));
  const liveFeed = feed.slice(0, 6);

  return (
    <div>
      <PageHeader
        eyebrow={statewide ? 'Lagos State · Executive command view' : 'Scoped command view'}
        title="Executive Overview"
        subtitle={`${data.event.name} — all figures are live database queries${meta?.demoMode ? ' over simulated demonstration records' : ''}.`}
        actions={
          <>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <Database className="h-3.5 w-3.5" /> Last database update: <span className="font-semibold text-ink">{s.lastDatabaseUpdate ? timeAgo(s.lastDatabaseUpdate) : '—'}</span>
            </div>
            <Button size="sm" variant="secondary" icon={RefreshCw} loading={loading} onClick={() => reload()}>
              Refresh
            </Button>
          </>
        }
      />

      {meta?.demoMode && (
        <Notice className="mb-5" title="Demonstration data">
          Figures on this page are computed from simulated records in the demonstration database. They are not real election operational figures.
        </Notice>
      )}

      {/* Coverage hero */}
      <div className="mb-5 grid gap-4 xl:grid-cols-[1.3fr_2fr]">
        <div className="relative overflow-hidden rounded-xl bg-brand-800 p-6 text-white shadow-card">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full border-[18px] border-white/5" />
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-200">Polling-unit reporting coverage</div>
            <ConnectionPill compact />
          </div>
          <div className="mt-3 flex items-end gap-3">
            <div className="text-6xl font-black leading-none tracking-tight tabular">{fmtPct(s.coveragePct)}</div>
          </div>
          <div className="mt-2 text-sm text-brand-100/80">
            <span className="font-bold text-white tabular">{fmtNum(s.pusReporting)}</span> of {fmtNum(s.pollingUnits)} polling units have reported
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10">
            <div className="flex h-full">
              <div className="bg-brand-300 transition-all duration-700" style={{ width: `${s.coveragePct}%` }} />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-center">
            <div>
              <div className="text-xl font-extrabold tabular">{fmtNum(s.reportsVerified)}</div>
              <div className="text-[10.5px] uppercase tracking-wide text-brand-200">Verified</div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-gold-300 tabular">{fmtNum(s.reportsAwaiting)}</div>
              <div className="text-[10.5px] uppercase tracking-wide text-brand-200">Unverified</div>
            </div>
            <div>
              <div className="text-xl font-extrabold tabular">{fmtNum(s.openIncidents)}</div>
              <div className="text-[10.5px] uppercase tracking-wide text-brand-200">Open incidents</div>
            </div>
          </div>
          <div className="mt-4 text-[10.5px] text-brand-200/70">Refreshed {refreshedAt ? fmtDateTime(refreshedAt) : '—'} · updates automatically</div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Kpi label="Total LGAs" value={fmtNum(s.lgas)} icon={Landmark} to="/lgas" />
          <Kpi label="Total wards" value={fmtNum(s.wards)} icon={MapIcon} to="/wards" />
          <Kpi label="Total polling units" value={fmtNum(s.pollingUnits)} icon={Building2} to="/polling-units" />
          <Kpi label="Registered field agents" value={fmtNum(s.agentsRegistered)} icon={Users} sub="Active observers" />
          <Kpi label="Agents checked in" value={fmtNum(s.agentsCheckedIn)} icon={UserCheck} sub={`${fmtPct(data.checkins.checkInPct)} of registered`} />
          <Kpi label="PUs reporting" value={fmtNum(s.pusReporting)} icon={Radio} sub={`${fmtPct(s.coveragePct)} coverage`} to="/polling-units" />
          <Kpi label="PUs yet to report" value={fmtNum(s.pusNotReporting)} icon={CircleOff} tone="slate" to="/polling-units" />
          <Kpi label="Reports received" value={fmtNum(s.reportsReceived)} icon={FileText} to="/reports" />
          <Kpi label="Awaiting verification" value={fmtNum(s.reportsAwaiting)} icon={Hourglass} tone="gold" to="/verification" />
          <Kpi label="Open incidents" value={fmtNum(s.openIncidents)} icon={AlertTriangle} tone="red" to="/incidents" />
          <Kpi label="Resolved incidents" value={fmtNum(s.resolvedIncidents)} icon={CheckCircle2} tone="brand" sub="Resolved or closed" to="/incidents" />
          <Kpi label="Reports rejected" value={fmtNum(s.reportsRejected)} icon={FileText} tone="slate" sub="After review" />
        </div>
      </div>

      {/* Charts row 1 */}
      <div className="mb-5 grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <Card title={`A. Reporting coverage across ${statewide ? 'LGAs' : 'wards'}`} subtitle="Polling units by report status" icon={Radio} actions={<Link to="/analytics" className="text-xs font-semibold text-brand-700 hover:underline">Analytics →</Link>}>
          <CoverageBars rows={data.coverage.rows} height={Math.max(260, data.coverage.rows.length * 22 + 60)} />
        </Card>
        <div className="grid gap-5">
          <Card title="B. Reports received over time" subtitle="Final submissions, Africa/Lagos time" icon={Clock}>
            <ReportsOverTime series={data.overTime.series} unit={data.overTime.unit} height={240} />
          </Card>
          <Card title="E. Report verification progress" icon={CheckCircle2} subtitle="Verified and unverified reports shown separately">
            <Donut data={verificationData} height={170} centerLabel="Reports" />
          </Card>
        </div>
      </div>

      {/* Charts row 2 */}
      <div className="mb-5 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="C. Field agent check-in" icon={UserCheck} subtitle={`${fmtNum(data.checkins.checkedIn)} of ${fmtNum(data.checkins.registered)} active observers`}>
          <Donut data={checkinData} height={170} centerValue={fmtPct(data.checkins.checkInPct)} centerLabel="Checked in" />
        </Card>
        <Card title="D. Incident distribution" icon={AlertTriangle} subtitle="Documented administrative observations by category">
          <Donut data={incidentData} height={170} centerLabel="Incidents" />
        </Card>
        <Card title="Reporting coverage percentage" icon={Activity} subtitle={`Ranked ${statewide ? 'LGAs' : 'wards'}`} bodyClass="p-0">
          <ul className="max-h-[260px] divide-y divide-line/60 overflow-y-auto scroll-thin">
            {[...data.coverage.rows].sort((a, b) => b.coveragePct - a.coveragePct).map((r) => (
              <li key={r._id} className="px-5 py-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">{r.name}</span>
                  <span className="font-bold tabular">{fmtPct(r.coveragePct)}</span>
                </div>
                <ProgressBar value={r.coveragePct} tone={r.coveragePct < 40 ? 'red' : r.coveragePct < 65 ? 'gold' : 'brand'} className="mt-1" />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title={`F. ${statewide ? 'LGA' : 'Ward'}-level operational reporting comparison`} icon={Activity} subtitle="Top 12 by reports received" className="mb-5">
        <SimpleBars data={comparison} bars={[{ key: 'Reports', color: PALETTE.green }, { key: 'Agents checked in', color: PALETTE.greenLight }, { key: 'Open incidents', color: PALETTE.orange }]} height={300} />
      </Card>

      {/* Feeds */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card title="Recent reports" icon={FileText} bodyClass="p-0" actions={<Link to="/reports" className="text-xs font-semibold text-brand-700 hover:underline">All reports →</Link>}>
          {!data.recentReports.length ? (
            <EmptyState title="No reports yet" />
          ) : (
            <ul className="divide-y divide-line/60">
              {data.recentReports.map((r) => (
                <li key={r._id}>
                  <Link to={`/reports/${r._id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Mono className="text-ink">{r.reference}</Mono>
                        {r.isDemo && <DemoTag />}
                      </div>
                      <div className="truncate text-xs text-muted">
                        {r.pollingUnit?.code} · {r.lga?.name}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge map={REPORT_STATUS} value={r.status} />
                      <span className="text-[10.5px] text-muted">{timeAgo(r.submittedAt)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent incidents" icon={AlertTriangle} bodyClass="p-0" actions={<Link to="/incidents" className="text-xs font-semibold text-brand-700 hover:underline">All incidents →</Link>}>
          {!data.recentIncidents.length ? (
            <EmptyState title="No incidents documented" />
          ) : (
            <ul className="divide-y divide-line/60">
              {data.recentIncidents.map((i) => (
                <li key={i._id}>
                  <Link to={`/incidents/${i._id}`} className="block px-5 py-2.5 hover:bg-slate-50">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Mono className="text-ink">{i.reference}</Mono>
                        {i.isDemo && <DemoTag />}
                      </div>
                      <div className="flex gap-1">
                        <StatusBadge map={PRIORITY} value={i.priority} />
                        <StatusBadge map={INCIDENT_STATUS} value={i.status} />
                      </div>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-ink-soft">{i.title}</div>
                    <div className="text-[10.5px] text-muted">
                      {i.pollingUnit?.code} · {i.lga?.name} · {CONFIRMATION[i.confirmation]?.label} · {timeAgo(i.createdAt)}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid gap-5">
          <Card title="Activity timeline" icon={Activity} bodyClass="p-0" subtitle="Live operational events">
            <ul className="max-h-[300px] overflow-y-auto px-5 py-3 scroll-thin">
              {liveFeed.map((a) => (
                <li key={a.id} className="flash-in relative mb-3 border-l-2 border-gold-400 pl-3">
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-gold-700">Live · {timeAgo(a.at)}</div>
                  <Link to={a.link || '#'} className="text-xs font-medium text-ink hover:underline">{a.text}</Link>
                </li>
              ))}
              {data.timeline.map((t) => (
                <li key={t._id} className="relative mb-3 border-l-2 border-line pl-3">
                  <div className="text-[10.5px] text-muted">{fmtDateTime(t.createdAt)}</div>
                  <div className="text-xs text-ink">
                    <span className="font-semibold">{actionLabel(t.action)}</span> {t.entityRef && <Mono>{t.entityRef}</Mono>}
                  </div>
                  <div className="text-[10.5px] text-muted">{t.actorName}</div>
                </li>
              ))}
              {!data.timeline.length && !liveFeed.length && <EmptyState title="No activity yet" />}
            </ul>
          </Card>
          {statewide && (
            <Card title="Latest administrative updates" icon={ScrollText} bodyClass="p-0">
              {!data.adminUpdates.length ? (
                <EmptyState title="No administrative updates" />
              ) : (
                <ul className="divide-y divide-line/60">
                  {data.adminUpdates.map((u) => (
                    <li key={u._id} className="px-5 py-2">
                      <div className="text-xs font-semibold text-ink">{actionLabel(u.action)}</div>
                      <div className="text-[10.5px] text-muted">
                        {u.entityRef ? `${u.entityRef} · ` : ''}
                        {u.actorName} · {timeAgo(u.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

