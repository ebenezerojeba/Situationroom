import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, UserCheck, Send, Save, AlertTriangle, FileText, CheckCircle2, ChevronRight, Clock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useApi, useAction } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Card, Button, Spinner, ErrorState, StatusBadge, Mono, Notice, Badge } from '../../components/ui';
import ReportFields, { EMPTY_SHEET, missingSheetFields, sheetPayload } from '../../components/ReportFields';
import IncidentForm from '../../components/IncidentForm';
import PrintSheetsButton from '../../components/PrintSheetsButton';
import { REPORT_STATUS, fmtDateTime, timeAgo } from '../../utils/format';

const EMPTY = EMPTY_SHEET;
const DRAFT_KEY = 'apc_sr_field_draft';

const newSubmissionId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

export default function FieldPortal() {
  const { eventId, event } = useApp();
  const { data, error, reload } = useApi('/observer/me', { event: eventId }, { enabled: !!eventId });
  const { run, pending } = useAction();
  const [values, setValues] = useState(EMPTY);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // One idempotency key per submission attempt: network retries cannot create duplicates.
  const [submissionId, setSubmissionId] = useState(newSubmissionId);

  const reports = data?.reports || [];
  const eventReports = reports.filter((r) => r.electionEvent?._id === eventId);
  const draft = eventReports.find((r) => r.status === 'draft');
  const finalReport = eventReports.find((r) => r.status !== 'draft');

  useEffect(() => {
    if (draft) {
      setValues({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, draft[k] ?? EMPTY[k]])) });
    } else {
      // Recover unsaved local work (e.g. lost signal before saving).
      try {
        const local = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
        if (local?.eventId === eventId) setValues({ ...EMPTY, ...local.values });
      } catch {
        /* ignore */
      }
    }
  }, [draft?._id, eventId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ eventId, values }));
    } catch {
      /* ignore */
    }
  }, [values, eventId]);

  const missing = useMemo(() => missingSheetFields(values), [values]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Spinner label="Loading your assignment…" />;

  const pu = data.agent.pollingUnit;
  const closed = event?.status === 'closed';

  const payload = (action) => ({ ...sheetPayload(values), action, ...(action === 'submit' ? { clientSubmissionId: submissionId } : {}) });
  const save = async (action) => {
    const body = payload(action);
    const res = await run(
      () => (draft ? api.patch(`/reports/${draft._id}`, body) : api.post('/reports', { ...body, pollingUnit: pu._id, electionEvent: eventId })),
      { success: action === 'submit' ? 'Report submitted to the Situation Room' : 'Draft saved' }
    );
    if (action === 'submit') {
      setConfirming(false);
      setSubmissionId(newSubmissionId());
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
    }
    reload();
    return res;
  };

  return (
    <div className="space-y-4">
      {/* Assignment */}
      <div className="overflow-hidden rounded-2xl bg-brand-800 text-white shadow-card">
        <div className="px-5 py-4">
          <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-brand-200">Your assignment · {event?.name}</div>
          <div className="mt-1 flex items-start gap-2">
            <MapPin className="mt-1 h-5 w-5 shrink-0 text-gold-400" />
            <div>
              <div className="text-lg font-extrabold leading-tight">{pu?.name}</div>
              <div className="font-mono text-sm text-brand-100">{pu?.code}</div>
              <div className="text-xs text-brand-200">{data.agent.ward?.name} · {data.agent.lga?.name} LGA</div>
            </div>
          </div>
          <div className="mt-3 text-xs text-brand-200">Observer reference <span className="font-mono font-semibold text-white">{data.agent.agentRef}</span></div>
        </div>
        <div className="flex items-center justify-between gap-3 bg-brand-900/60 px-5 py-3">
          {data.checkedInAt ? (
            <div className="flex items-center gap-2 text-sm font-semibold text-brand-100">
              <UserCheck className="h-5 w-5 text-gold-400" /> Checked in at {fmtDateTime(data.checkedInAt)}
            </div>
          ) : (
            <>
              <div className="text-sm text-brand-100">Not checked in yet</div>
              <Button variant="gold" icon={UserCheck} loading={pending} disabled={closed} onClick={async () => { await run(() => api.post('/observer/checkin', { electionEvent: eventId }), { success: 'Checked in' }); reload(); }}>
                Check in now
              </Button>
            </>
          )}
        </div>
      </div>

      {closed && <Notice tone="slate">This election event is closed. Reporting is no longer open.</Notice>}

      {/* Report */}
      {finalReport ? (
        <Card title="Report submitted" icon={CheckCircle2}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Mono className="text-ink">{finalReport.reference}</Mono>
              <div className="text-xs text-muted">Submitted {fmtDateTime(finalReport.submittedAt)}</div>
            </div>
            <StatusBadge map={REPORT_STATUS} value={finalReport.status} />
          </div>
          <p className="mt-3 text-sm text-ink-soft">Your final report has been received. It cannot be submitted twice. If a correction is needed, record an amendment — your original submission is preserved.</p>
          <Link to={`/field/reports/${finalReport._id}`}>
            <Button variant="secondary" className="mt-3 w-full">View report / record amendment</Button>
          </Link>
        </Card>
      ) : (
        <Card title="Polling Units Monitor's Report Sheet" icon={FileText} subtitle={draft ? `Draft ${draft.reference} · saved ${timeAgo(draft.updatedAt)}` : 'Complete and submit once'}>
          {!data.checkedInAt && <Notice className="mb-4">Check in before submitting your report so the Situation Room can confirm your presence.</Notice>}
          <ReportFields values={values} onChange={setValues} disabled={closed} />
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" size="lg" icon={Save} loading={pending} disabled={closed} onClick={() => save('draft')}>Save draft</Button>
            <Button size="lg" icon={Send} disabled={closed || missing.length > 0} onClick={() => setConfirming(true)}>Submit final report</Button>
          </div>
          {missing.length > 0 && <p className="mt-2 text-xs text-muted">Required before submission: {missing.join(', ')}.</p>}
        </Card>
      )}

      {confirming && (
        <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-brand-950/50 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-pop sm:rounded-2xl">
            <h3 className="text-base font-bold">Submit final report?</h3>
            <p className="mt-1 text-sm text-muted">
              Once submitted, the report is sent to the Situation Room for verification and cannot be submitted again. Corrections are recorded as amendments.
            </p>
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs">
              <div><b>Polling unit:</b> {pu?.code}</div>
              <div><b>INEC officials arrived:</b> {fmtDateTime(values.arrivalTime)}</div>
              <div><b>Voters present:</b> {values.votersPresent}</div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="secondary" size="lg" onClick={() => setConfirming(false)} disabled={pending}>Go back</Button>
              <Button size="lg" icon={Send} loading={pending} onClick={() => save('submit').catch(() => {})}>Submit</Button>
            </div>
          </div>
        </div>
      )}

      <Card title="Paper backup" icon={FileText}>
        <p className="text-sm text-ink-soft">Print the monitor's report sheet for your polling unit to fill on paper if network is unavailable, then enter it here once connected.</p>
        <PrintSheetsButton className="mt-3 w-full" size="lg" label="Print my report sheet" />
      </Card>

      {/* Incident */}
      <Card title="Report an administrative incident" icon={AlertTriangle}>
        <p className="text-sm text-ink-soft">Document an administrative issue at your polling unit, such as missing materials, delays or technical difficulties. Record only what you observed.</p>
        <Button variant="secondary" size="lg" className="mt-3 w-full" icon={AlertTriangle} disabled={closed} onClick={() => setIncidentOpen(true)}>Document incident</Button>
      </Card>

      {/* History */}
      <Card title="My submissions" icon={Clock} bodyClass="p-0">
        {!reports.length ? (
          <div className="px-5 py-6 text-center text-sm text-muted">No submissions yet.</div>
        ) : (
          <ul className="divide-y divide-line/60">
            {reports.map((r) => (
              <li key={r._id}>
                <Link to={`/field/reports/${r._id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <Mono className="text-ink">{r.reference}</Mono>
                    <div className="truncate text-xs text-muted">{r.electionEvent?.name} · {r.submittedAt ? fmtDateTime(r.submittedAt) : `Draft, saved ${timeAgo(r.updatedAt)}`}</div>
                    {r.amendments?.length > 0 && <Badge tone="gold" className="mt-1">{r.amendments.length} amendment(s)</Badge>}
                  </div>
                  <StatusBadge map={REPORT_STATUS} value={r.status} />
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <IncidentForm open={incidentOpen} onClose={() => setIncidentOpen(false)} fixedPu={pu} />
    </div>
  );
}
