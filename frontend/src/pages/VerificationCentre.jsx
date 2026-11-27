import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, XCircle, PlayCircle, MessageSquarePlus, Check, X, Files, AlertTriangle, ClipboardCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Spinner, StatusBadge, Mono, DemoTag, Button, Tabs, Textarea, Checkbox, Pagination, EmptyState, KeyValue, Badge, cx } from '../components/ui';
import { OriginalVsCurrent, AmendmentTrail, VerificationTrail } from '../components/ReportContent';
import { REPORT_STATUS, INCIDENT_STATUS, fmtDateTime, timeAgo, BVAS, TRANSMISSION } from '../utils/format';

export default function VerificationCentre() {
  const { eventId, meta } = useApp();
  const [params, setParams] = useSearchParams();
  const [bucket, setBucket] = useState('pending');
  const [page, setPage] = useState(1);
  const selected = params.get('report');
  useEffect(() => setPage(1), [bucket]);

  const queue = useApi('/verification/queue', { event: eventId, bucket, page, limit: 20 }, { refreshOn: ['report:new', 'report:updated'], enabled: !!eventId });
  const counts = queue.data?.counts || {};
  const pendingCount = (counts.submitted || 0) + (counts.awaiting_review || 0) + (counts.under_verification || 0);
  const select = (id) => setParams(id ? { report: id } : {});

  return (
    <div>
      <PageHeader
        eyebrow="Verification"
        title="Verification Centre"
        subtitle="Review original submissions, compare supporting records, record notes and approve or reject field reports. Every decision is attributed and timestamped."
      />
      <Tabs
        value={bucket}
        onChange={setBucket}
        tabs={[
          { value: 'pending', label: 'Pending review', count: pendingCount },
          { value: 'mine', label: 'Under my verification' },
          { value: 'verified', label: 'Verified', count: counts.verified || 0 },
          { value: 'rejected', label: 'Rejected', count: counts.rejected || 0 },
        ]}
      />
      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <Card bodyClass="p-0" className="self-start xl:sticky xl:top-0">
          {queue.error ? (
            <div className="p-4"><ErrorState error={queue.error} onRetry={queue.reload} /></div>
          ) : !queue.data ? (
            <Spinner />
          ) : !queue.data.items.length ? (
            <EmptyState icon={ShieldCheck} title="Queue is clear" message="No reports in this view." />
          ) : (
            <ul className="divide-y divide-line/60 xl:max-h-[calc(100vh-260px)] xl:overflow-y-auto scroll-thin">
              {queue.data.items.map((r) => (
                <li key={r._id}>
                  <button onClick={() => select(r._id)} className={cx('w-full px-4 py-3 text-left hover:bg-slate-50', selected === r._id && 'bg-brand-50 ring-1 ring-inset ring-brand-200')}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5"><Mono className="text-ink">{r.reference}</Mono>{r.isDemo && <DemoTag />}</span>
                      <StatusBadge map={REPORT_STATUS} value={r.status} />
                    </div>
                    <div className="mt-0.5 truncate text-xs text-ink-soft">{r.pollingUnit?.code} · {r.lga?.name}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-muted">
                      <span>Observer {r.observer?.agentRef}</span>
                      <span>{timeAgo(r.submittedAt)}</span>
                    </div>
                    {r.amendments?.length > 0 && <Badge tone="gold" className="mt-1">{r.amendments.length} amendment(s)</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {queue.data && <Pagination page={queue.data.page} pages={queue.data.pages} total={queue.data.total} limit={queue.data.limit} onChange={setPage} />}
        </Card>
        <div>
          {selected ? (
            <Workspace id={selected} requireChecklist={meta?.settings?.requireVerificationChecklist !== false} onDone={() => queue.reload(true)} />
          ) : (
            <Card>
              <EmptyState icon={ClipboardCheck} title="Select a report to review" message="Choose a report from the queue to open the verification workspace." />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function CheckRow({ ok, label, detail }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
      <span>
        <span className="font-medium text-ink">{label}</span>
        {detail && <span className="block text-xs text-muted">{detail}</span>}
      </span>
    </li>
  );
}

function Workspace({ id, requireChecklist, onDone }) {
  const { user } = useAuth();
  const { data, error, reload } = useApi(`/verification/reports/${id}`, {}, { refreshOn: ['report:updated'] });
  const { run, pending } = useAction();
  const [notes, setNotes] = useState('');
  const [checks, setChecks] = useState({ pollingUnitMatches: false, observerAssigned: false, timestampsConsistent: false, corroborated: false });
  useEffect(() => {
    setNotes('');
    setChecks({ pollingUnitMatches: false, observerAssigned: false, timestampsConsistent: false, corroborated: false });
  }, [id]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Spinner />;
  const { report: r, records, otherReports, incidents, automatedChecks: ac } = data;
  const pending_ = ['submitted', 'awaiting_review', 'under_verification'].includes(r.status);
  const lockedByOther = r.status === 'under_verification' && r.verification?.reviewer && r.verification.reviewer._id !== user._id;
  const checklistDone = checks.pollingUnitMatches && checks.observerAssigned && checks.timestampsConsistent;

  const act = async (fn, msg) => {
    await run(fn, { success: msg });
    reload();
    onDone();
  };

  return (
    <div className="space-y-5">
      <Card
        title={<span className="flex items-center gap-2 normal-case"><span className="font-mono text-sm">{r.reference}</span>{r.isDemo && <DemoTag />}</span>}
        subtitle={`${r.pollingUnit?.name} (${r.pollingUnit?.code}) · ${r.ward?.name} · ${r.lga?.name} LGA`}
        actions={
          <>
            <StatusBadge map={REPORT_STATUS} value={r.status} />
            <Link to={`/reports/${r._id}`} className="text-xs font-semibold text-brand-700 hover:underline">Full record →</Link>
          </>
        }
      >
        <KeyValue
          cols={3}
          items={[
            ['Observer', `${r.observer?.fullName} (${r.observer?.agentRef})`],
            ['Submitted', fmtDateTime(r.submittedAt)],
            ['Reviewer', r.verification?.reviewer ? `${r.verification.reviewer.name}` : 'Not yet assigned'],
          ]}
        />
        <div className="mt-4">
          <OriginalVsCurrent report={r} />
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Automated record checks" icon={ClipboardCheck} subtitle="Computed from platform records">
          <ul className="space-y-2">
            <CheckRow ok={ac.observerAssigned} label="Observer is assigned to this polling unit" />
            <CheckRow ok={ac.observerActive} label="Observer account is active" />
            <CheckRow ok={ac.observerCheckedIn} label="Observer checked in for this event" detail={ac.checkInAt ? `Checked in ${fmtDateTime(ac.checkInAt)}` : 'No check-in recorded'} />
            <CheckRow ok={ac.arrivalBeforeSubmission} label="Arrival time precedes submission" />
            <CheckRow ok={ac.corroboratingReports > 0} label="Corroborating reports from same polling unit" detail={`${ac.corroboratingReports} other report(s)`} />
            <CheckRow ok={ac.amendments === 0} label="No amendments" detail={ac.amendments ? `${ac.amendments} amendment(s) — review the changes` : undefined} />
          </ul>
        </Card>
        <Card title="Supporting records" icon={Files} subtitle="Same polling unit, same event" bodyClass="p-0">
          <div className="px-5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wide text-muted">Other reports</div>
          {!otherReports.length ? <div className="px-5 pb-3 text-xs text-muted">None</div> : (
            <ul className="divide-y divide-line/60">
              {otherReports.map((o) => (
                <li key={o._id} className="px-5 py-2 text-xs">
                  <div className="flex items-center justify-between"><Mono>{o.reference}</Mono><StatusBadge map={REPORT_STATUS} value={o.status} /></div>
                  <div className="text-muted">{o.observer?.agentRef} · BVAS {BVAS[o.bvasPerformance] || '—'} · Transmission {TRANSMISSION[o.transmission] || '—'} · Voters {o.votersPresent ?? '—'}</div>
                </li>
              ))}
            </ul>
          )}
          <div className="px-5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wide text-muted">Incidents at this polling unit</div>
          {!incidents.length ? <div className="px-5 pb-3 text-xs text-muted">None documented</div> : (
            <ul className="divide-y divide-line/60">
              {incidents.map((i) => (
                <li key={i._id} className="px-5 py-2 text-xs">
                  <Link to={`/incidents/${i._id}`} className="flex items-center justify-between hover:underline">
                    <span className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5 text-orange-600" /> {i.title}</span>
                    <StatusBadge map={INCIDENT_STATUS} value={i.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {pending_ && (
        <Card title="Verification decision" icon={ShieldCheck} subtitle={`Recorded as ${user.name} · ${fmtDateTime(new Date())}`}>
          {lockedByOther ? (
            <div className="text-sm text-muted">This report is being verified by {r.verification.reviewer.name}.</div>
          ) : r.status !== 'under_verification' ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">Start verification to lock this report for your review and record a decision.</p>
              <Button icon={PlayCircle} loading={pending} onClick={() => act(() => api.post(`/verification/reports/${id}/start`), 'Verification started')}>Start verification</Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="mb-1 text-xs font-semibold text-ink-soft">Reviewer checklist {requireChecklist && <span className="text-red-600">(required to approve)</span>}</div>
                <div className="grid gap-1 sm:grid-cols-2">
                  <Checkbox checked={checks.pollingUnitMatches} onChange={(v) => setChecks({ ...checks, pollingUnitMatches: v })} label="Polling-unit details match the directory" />
                  <Checkbox checked={checks.observerAssigned} onChange={(v) => setChecks({ ...checks, observerAssigned: v })} label="Observer is authorised for this polling unit" />
                  <Checkbox checked={checks.timestampsConsistent} onChange={(v) => setChecks({ ...checks, timestampsConsistent: v })} label="Timestamps are consistent" />
                  <Checkbox checked={checks.corroborated} onChange={(v) => setChecks({ ...checks, corroborated: v })} label="Corroborated by supporting records (optional)" />
                </div>
              </div>
              <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Verification notes — required for a decision (min 5 characters)" />
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" icon={MessageSquarePlus} disabled={notes.trim().length < 2} loading={pending} onClick={() => act(() => api.post(`/verification/reports/${id}/notes`, { notes }), 'Note recorded').then(() => setNotes(''))}>Add note only</Button>
                <Button variant="danger" icon={XCircle} disabled={notes.trim().length < 5} loading={pending} onClick={() => act(() => api.post(`/verification/reports/${id}/decision`, { decision: 'reject', notes, checks }), 'Report rejected')}>Reject</Button>
                <Button icon={CheckCircle2} disabled={notes.trim().length < 5 || (requireChecklist && !checklistDone)} loading={pending} onClick={() => act(() => api.post(`/verification/reports/${id}/decision`, { decision: 'verify', notes, checks }), 'Report verified')}>Approve &amp; verify</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <VerificationTrail records={records} />
        <AmendmentTrail amendments={r.amendments} />
      </div>
    </div>
  );
}
