import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileDown, Printer, Sheet } from 'lucide-react';
import { useApi, useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { ErrorState, Spinner, Button, BrandMark } from '../components/ui';
import { fmtDateTime, fmtNum, fmtPct, INCIDENT_CATEGORY } from '../utils/format';

const ROLE = { super_admin: 'Super Admin', state_admin: 'State Admin', lga_coordinator: 'LGA Coordinator', ward_coordinator: 'Ward Coordinator', verification_officer: 'Verification Officer', viewer: 'Viewer' };

function Section({ title, children }) {
  return (
    <section className="mt-7 break-inside-avoid">
      <h2 className="mb-3 flex items-center gap-2 text-[13px] font-extrabold uppercase tracking-[0.08em] text-brand-800">
        <span className="h-4 w-1 rounded bg-gold-500" /> {title}
      </h2>
      {children}
    </section>
  );
}

function T({ cols, rows }) {
  return (
    <table className="w-full text-[12.5px]">
      <thead>
        <tr className="bg-brand-700 text-left text-white">
          {cols.map((c) => <th key={c.label} className={`px-2.5 py-1.5 font-semibold ${c.right ? 'text-right' : ''}`}>{c.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={i % 2 ? '' : 'bg-brand-50/50'}>
            {cols.map((c) => <td key={c.label} className={`px-2.5 py-1.5 ${c.right ? 'text-right tabular' : ''}`}>{c.render(r)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function SituationReportView() {
  const { id } = useParams();
  const { data: sr, error, reload } = useApi(`/situation-reports/${id}`);
  const { run, pending } = useAction();
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!sr) return <Spinner />;
  const s = sr.snapshot;
  const o = s.overview;

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/situation-reports" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Situation reports
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
          <Button variant="secondary" icon={Sheet} loading={pending} onClick={() => run(() => api.download(`/situation-reports/${id}/csv`, {}, `${sr.reference}.csv`))}>CSV</Button>
          <Button icon={FileDown} loading={pending} onClick={() => run(() => api.download(`/situation-reports/${id}/pdf`, {}, `${sr.reference}.pdf`))}>Download PDF</Button>
        </div>
      </div>

      <article className="print-page mx-auto max-w-[900px] overflow-hidden rounded-xl border border-line bg-white shadow-card">
        <header className="bg-brand-900 px-8 py-6 text-white">
          <div className="flex items-start justify-between gap-4">
            <BrandMark />
            {sr.containsDemoData && (
              <div className="rounded-md bg-gold-500 px-3 py-1.5 text-center text-brand-950">
                <div className="text-[11px] font-extrabold uppercase tracking-wider">Demonstration Environment</div>
                <div className="text-[10px]">Simulated data — not operational figures</div>
              </div>
            )}
          </div>
          <div className="mt-1 text-[11px] text-brand-200">Election Operations and Situation Room · Centralised Election Monitoring, Field Reporting and Operational Intelligence</div>
        </header>
        <div className="h-1 bg-gold-500" />
        <div className="px-8 py-7">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Situation report · {sr.reference}</div>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-ink">{sr.title}</h1>
          <dl className="mt-4 grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-2">
            {[
              ['Election event', s.event.name],
              ['Coverage area', s.scopeLabel || 'Lagos State (all 20 LGAs)'],
              ['Reporting period', `${s.period.start ? fmtDateTime(s.period.start) : 'Start of event'} – ${fmtDateTime(s.period.end)}`],
              ['Data generated', fmtDateTime(s.generatedAt)],
              ['Prepared by', `${sr.preparedByName} (${ROLE[sr.preparedByRole] || sr.preparedByRole})`],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="w-32 shrink-0 font-semibold text-muted">{k}</dt>
                <dd className="text-ink">{v}</dd>
              </div>
            ))}
          </dl>

          <Section title="Executive summary">
            <p className="text-[14px] leading-relaxed text-ink">{sr.summary}</p>
          </Section>

          <Section title="Key figures">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                ['Polling units', fmtNum(o.pollingUnits)],
                ['PU reporting coverage', `${fmtPct(o.coveragePct)}`],
                ['PUs reporting', fmtNum(o.pusReporting)],
                ['PUs yet to report', fmtNum(o.pusNotReporting)],
                ['Reports received', fmtNum(o.reportsReceived)],
                ['Reports verified', fmtNum(o.reportsVerified)],
                ['Reports awaiting review', fmtNum(o.reportsAwaiting)],
                ['Reports rejected', fmtNum(o.reportsRejected)],
                ['Agents checked in', `${fmtNum(o.agentsCheckedIn)} / ${fmtNum(o.agentsRegistered)}`],
                ['Open incidents', fmtNum(o.openIncidents)],
                ['Resolved / closed incidents', fmtNum(o.resolvedIncidents)],
                ['Wards', fmtNum(o.wards)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-line border-l-4 border-l-brand-600 px-3 py-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">{k}</div>
                  <div className="text-lg font-extrabold tabular text-ink">{v}</div>
                </div>
              ))}
            </div>
          </Section>

          <Section title={`${s.groupLabel}-level reporting statistics`}>
            <T
              rows={s.lgaRows}
              cols={[
                { label: s.groupLabel, render: (r) => <span className="font-semibold">{r.name}</span> },
                { label: 'PUs', right: true, render: (r) => r.pollingUnits },
                { label: 'Reporting', right: true, render: (r) => r.reporting },
                { label: 'Coverage', right: true, render: (r) => fmtPct(r.coveragePct) },
                { label: 'Reports', right: true, render: (r) => r.reports },
                { label: 'Verified', right: true, render: (r) => r.verified },
                { label: 'Awaiting', right: true, render: (r) => r.awaiting },
                { label: 'Open inc.', right: true, render: (r) => r.openIncidents },
              ]}
            />
          </Section>

          <Section title="Incident summary">
            {!s.incidents.byCategory.length ? (
              <p className="text-sm text-muted">No incidents were documented in this reporting period.</p>
            ) : (
              <>
                <T
                  rows={s.incidents.byCategory}
                  cols={[
                    { label: 'Category', render: (r) => INCIDENT_CATEGORY[r._id] },
                    { label: 'Total', right: true, render: (r) => r.total },
                    { label: 'Open', right: true, render: (r) => r.open },
                    { label: 'Resolved / closed', right: true, render: (r) => r.resolved },
                  ]}
                />
                <p className="mt-2 text-xs text-muted">Incident entries are documented administrative observations and remain unconfirmed unless marked otherwise.</p>
              </>
            )}
          </Section>

          <Section title={`Outstanding administrative issues (${s.outstandingTotal})`}>
            {!s.outstanding.length ? (
              <p className="text-sm text-muted">There are no open incidents.</p>
            ) : (
              <T
                rows={s.outstanding}
                cols={[
                  { label: 'Reference', render: (r) => <span className="font-mono text-[11.5px]">{r.reference}</span> },
                  { label: 'Issue', render: (r) => r.title },
                  { label: 'PU', render: (r) => <span className="font-mono text-[11px]">{r.pu}</span> },
                  { label: 'LGA', render: (r) => r.lga },
                  { label: 'Priority', render: (r) => <span className={['high', 'critical'].includes(r.priority) ? 'font-bold text-red-700' : ''}>{r.priority}</span> },
                  { label: 'Status', render: (r) => r.status.replace('_', ' ') },
                ]}
              />
            )}
          </Section>

          <Section title="Data notes">
            <p className="text-xs leading-relaxed text-muted">
              Figures are drawn directly from the platform database at the time of generation. “Reporting” counts polling units with at least one finally submitted field report. Verified and unverified reports are shown separately. Corrections are recorded as amendments and original submissions are preserved. Restricted — for authorised recipients only.
            </p>
          </Section>
        </div>
      </article>
    </div>
  );
}
