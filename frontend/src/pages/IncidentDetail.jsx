import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, History, UserPlus, MessageSquarePlus, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Spinner, KeyValue, StatusBadge, Mono, DemoTag, Button, Field, Select, Textarea, Notice } from '../components/ui';
import { INCIDENT_STATUS, PRIORITY, INCIDENT_CATEGORY, CONFIRMATION, fmtDateTime } from '../utils/format';

const ROLE = { state_admin: 'State Admin', lga_coordinator: 'LGA Coordinator', ward_coordinator: 'Ward Coordinator' };
const NEXT = {
  open: ['under_review', 'assigned', 'resolved', 'closed'],
  under_review: ['assigned', 'resolved', 'closed', 'open'],
  assigned: ['under_review', 'resolved', 'closed'],
  resolved: ['closed', 'under_review'],
  closed: ['under_review'],
};

export default function IncidentDetail() {
  const { id } = useParams();
  const { can, user } = useAuth();
  const { data: inc, error, reload } = useApi(`/incidents/${id}`, {}, { refreshOn: ['incident:updated'] });
  const { run, pending } = useAction();
  const [status, setStatus] = useState({ status: '', note: '', resolutionNotes: '' });
  const [assign, setAssign] = useState({ assignedSupervisor: '', note: '' });
  const [note, setNote] = useState({ note: '', confirmation: '', priority: '' });
  const [supervisors, setSupervisors] = useState([]);

  useEffect(() => {
    if (inc && can('incidents:assign')) api.get('/incidents/supervisors', { pollingUnit: inc.pollingUnit._id }).then(setSupervisors).catch(() => {});
  }, [inc?.pollingUnit?._id, can]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!inc) return <Spinner />;

  const isAssignee = inc.assignedSupervisor?._id === user._id;
  const canManage = can('incidents:manage') || isAssignee;
  const canAssign = can('incidents:assign');
  const canConfirm = canAssign || isAssignee;

  const changeStatus = async () => {
    await run(() => api.patch(`/incidents/${id}/status`, status), { success: 'Incident status updated' });
    setStatus({ status: '', note: '', resolutionNotes: '' });
    reload();
  };
  const doAssign = async () => {
    await run(() => api.patch(`/incidents/${id}/assign`, assign), { success: 'Supervisor assigned and notified' });
    setAssign({ assignedSupervisor: '', note: '' });
    reload();
  };
  const addNote = async () => {
    const body = { note: note.note };
    if (note.confirmation) body.confirmation = note.confirmation;
    if (note.priority) body.priority = note.priority;
    await run(() => api.post(`/incidents/${id}/notes`, body), { success: 'Note recorded' });
    setNote({ note: '', confirmation: '', priority: '' });
    reload();
  };

  return (
    <div>
      <Link to="/incidents" className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Incident management
      </Link>
      <PageHeader
        eyebrow={<span className="flex items-center gap-2 font-mono">{inc.reference} {inc.isDemo && <DemoTag />}</span>}
        title={inc.title}
        subtitle={`${inc.pollingUnit?.name} (${inc.pollingUnit?.code}) · ${inc.ward?.name} · ${inc.lga?.name} LGA`}
        actions={
          <>
            <StatusBadge map={PRIORITY} value={inc.priority} />
            <StatusBadge map={INCIDENT_STATUS} value={inc.status} />
            <StatusBadge map={CONFIRMATION} value={inc.confirmation} />
          </>
        }
      />
      {inc.confirmation === 'unconfirmed' && (
        <Notice className="mb-5" title="Unconfirmed observation">This incident is a documented administrative observation and has not been confirmed. It should not be presented as an established fact.</Notice>
      )}
      {isAssignee && !['resolved', 'closed'].includes(inc.status) && (
        <Notice tone="green" className="mb-5" icon={CheckCircle2} title="Assigned to you">You are the supervisor for this incident. Update its status and record resolution notes below.</Notice>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <Card title="Incident record" icon={AlertTriangle}>
            <KeyValue
              cols={3}
              items={[
                ['Incident reference', <Mono key="r">{inc.reference}</Mono>],
                ['Category', INCIDENT_CATEGORY[inc.category]],
                ['Priority', <StatusBadge key="p" map={PRIORITY} value={inc.priority} />],
                ['Polling unit', <Mono key="pu">{inc.pollingUnit?.code}</Mono>],
                ['Ward', inc.ward?.name],
                ['LGA', inc.lga?.name],
                ['Reported by', inc.reportedBy?.name],
                ['Date reported', fmtDateTime(inc.createdAt)],
                ['Assigned supervisor', inc.assignedSupervisor ? `${inc.assignedSupervisor.name}` : 'Unassigned'],
                ['Status', <StatusBadge key="s" map={INCIDENT_STATUS} value={inc.status} />],
                ['Date resolved', fmtDateTime(inc.resolvedAt)],
                ['Election event', inc.electionEvent?.name],
              ]}
            />
            <div className="mt-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Description</div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{inc.description}</p>
            </div>
            {inc.resolutionNotes && (
              <div className="mt-4 rounded-lg border border-brand-200 bg-brand-50 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">Resolution notes</div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{inc.resolutionNotes}</p>
              </div>
            )}
          </Card>

          <Card title="History" icon={History} subtitle="Full audit trail of this incident">
            <ol className="space-y-3">
              {[...inc.history].reverse().map((h) => (
                <li key={h._id} className="border-l-2 border-line pl-3">
                  <div className="text-xs text-muted">{fmtDateTime(h.at)} · {h.by?.name || h.byName}</div>
                  <div className="text-sm font-medium text-ink">
                    {h.action.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}
                    {h.from && h.to && <span className="font-normal text-muted"> — {h.from.replace('_', ' ')} → {h.to.replace('_', ' ')}</span>}
                    {!h.from && h.to && h.action !== 'created' && <span className="font-normal text-muted"> — {h.to.replace('_', ' ')}</span>}
                  </div>
                  {h.note && <div className="text-sm text-ink-soft">{h.note}</div>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-5">
          {canAssign && !['resolved', 'closed'].includes(inc.status) && (
            <Card title={inc.assignedSupervisor ? 'Reassign supervisor' : 'Assign supervisor'} icon={UserPlus}>
              <div className="space-y-3">
                <Select value={assign.assignedSupervisor} onChange={(e) => setAssign({ ...assign, assignedSupervisor: e.target.value })} placeholder="Select authorised supervisor" options={supervisors.map((s) => ({ value: s._id, label: `${s.name} — ${ROLE[s.role]}` }))} />
                <Textarea placeholder="Assignment note (optional)" value={assign.note} onChange={(e) => setAssign({ ...assign, note: e.target.value })} />
                <Button className="w-full" onClick={doAssign} loading={pending} disabled={!assign.assignedSupervisor}>Assign and notify</Button>
              </div>
            </Card>
          )}

          {canManage && (
            <Card title="Update status" icon={CheckCircle2}>
              <div className="space-y-3">
                <Select value={status.status} onChange={(e) => setStatus({ ...status, status: e.target.value })} placeholder="Select new status" options={NEXT[inc.status].map((s) => ({ value: s, label: INCIDENT_STATUS[s].label }))} />
                {['resolved', 'closed'].includes(status.status) && (
                  <Field label="Resolution notes" required={status.status === 'resolved' || inc.status !== 'resolved'}>
                    <Textarea rows={3} value={status.resolutionNotes} onChange={(e) => setStatus({ ...status, resolutionNotes: e.target.value })} placeholder="Describe how the matter was addressed" />
                  </Field>
                )}
                <Textarea placeholder="Status note (optional)" value={status.note} onChange={(e) => setStatus({ ...status, note: e.target.value })} />
                <Button className="w-full" onClick={changeStatus} loading={pending} disabled={!status.status}>Update status</Button>
              </div>
            </Card>
          )}

          {canManage && (
            <Card title="Add note / review" icon={MessageSquarePlus}>
              <div className="space-y-3">
                <Textarea placeholder="Note" value={note.note} onChange={(e) => setNote({ ...note, note: e.target.value })} />
                {canConfirm && (
                  <div className="grid grid-cols-2 gap-2">
                    <Select value={note.confirmation} onChange={(e) => setNote({ ...note, confirmation: e.target.value })} placeholder="Confirmation…" options={Object.entries(CONFIRMATION).map(([k, v]) => ({ value: k, label: v.label }))} />
                    <Select value={note.priority} onChange={(e) => setNote({ ...note, priority: e.target.value })} placeholder="Priority…" options={Object.entries(PRIORITY).map(([k, v]) => ({ value: k, label: v.label }))} />
                  </div>
                )}
                <Button variant="secondary" className="w-full" onClick={addNote} loading={pending} disabled={note.note.trim().length < 2}>Record note</Button>
              </div>
            </Card>
          )}
          {!canManage && <Notice tone="slate">You have read-only access to this incident.</Notice>}
        </div>
      </div>
    </div>
  );
}
