import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Download, Pencil, Power, KeyRound, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions, useWardOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Table, Pagination, Modal, Button, Field, Input, Select, Mono, SearchInput, DemoTag, Badge, KeyValue, Spinner, StatusBadge, EmptyState } from '../components/ui';
import AgentForm from '../components/AgentForm';
import { fmtDateTime, timeAgo, REPORT_STATUS } from '../utils/format';

export default function FieldAgents() {
  const { eventId } = useApp();
  const { can } = useAuth();
  const lgas = useLgaOptions();
  const [params] = useSearchParams();
  const [f, setF] = useState({ lga: '', ward: '', status: '', type: '', checkedIn: params.get('checkedIn') || '', q: '' });
  const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const wards = useWardOptions(f.lga);
  const { run, pending } = useAction();

  useEffect(() => {
    const t = setTimeout(() => setDq(f.q), 300);
    return () => clearTimeout(t);
  }, [f.q]);
  useEffect(() => setPage(1), [f.lga, f.ward, f.status, f.type, f.checkedIn, dq]);

  const query = { event: eventId, lga: f.lga, ward: f.ward, status: f.status, type: f.type, checkedIn: f.checkedIn, q: dq };
  const { data, error, loading, reload } = useApi('/agents', { ...query, page, limit: 25 }, { refreshOn: ['agent:checkin', 'report:new'], enabled: !!eventId });

  return (
    <div>
      <PageHeader
        eyebrow="Field"
        title="Field Agents"
        subtitle="Registered authorised observers and operational supervisors, their assignments, check-in status and reporting activity."
        actions={
          <>
            <Button variant="secondary" icon={Download} loading={pending} onClick={() => run(() => api.download('/agents/export.csv', { event: eventId }, 'agents.csv'))}>Export CSV</Button>
            {can('agents:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Register agent</Button>}
          </>
        }
      />
      <Card bodyClass="p-0">
        <div className="grid gap-2 border-b border-line p-4 sm:grid-cols-3 xl:grid-cols-6">
          <SearchInput value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Name or agent ref…" className="xl:col-span-2" />
          <Select value={f.lga} onChange={(e) => setF({ ...f, lga: e.target.value, ward: '' })} placeholder="All LGAs" options={lgas} />
          <Select value={f.ward} onChange={(e) => setF({ ...f, ward: e.target.value })} placeholder="All wards" options={wards} disabled={!f.lga} />
          <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} placeholder="All roles" options={[{ value: 'observer', label: 'Observers' }, { value: 'supervisor', label: 'Supervisors' }]} />
          <Select value={f.checkedIn} onChange={(e) => setF({ ...f, checkedIn: e.target.value })} placeholder="Any check-in status" options={[{ value: 'true', label: 'Checked in' }, { value: 'false', label: 'Not checked in' }]} />
        </div>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            loading={loading}
            rows={data?.items}
            onRowClick={(a) => setViewing(a._id)}
            columns={[
              { label: 'Agent ref', render: (a) => <span className="flex items-center gap-1.5"><Mono className="text-ink">{a.agentRef}</Mono>{a.isDemo && <DemoTag />}</span> },
              { label: 'Full name', render: (a) => <span className="font-medium text-ink">{a.fullName}</span> },
              { label: 'Role', render: (a) => <Badge tone={a.type === 'supervisor' ? 'violet' : 'blue'}>{a.type === 'supervisor' ? 'Supervisor' : 'Observer'}</Badge> },
              { label: 'LGA', render: (a) => a.lga?.name },
              { label: 'Ward', render: (a) => <span className="block max-w-[160px] truncate">{a.ward?.name || '—'}</span> },
              { label: 'Polling unit', render: (a) => (a.pollingUnit ? <Mono>{a.pollingUnit.code}</Mono> : '—') },
              { label: 'Check-in', render: (a) => (a.type !== 'observer' ? '—' : a.checkedInAt ? <Badge tone="green" dot>{fmtDateTime(a.checkedInAt)}</Badge> : <Badge tone="slate">Not checked in</Badge>) },
              { label: 'Reports', align: 'right', key: 'reportsSubmitted' },
              { label: 'Contact', render: (a) => <span className="text-xs">{a.phone || '—'}</span> },
              { label: 'Account', render: (a) => <Badge tone={a.status === 'active' ? 'green' : 'red'}>{a.status}</Badge> },
              { label: 'Last activity', render: (a) => <span className="text-xs text-muted">{timeAgo(a.lastActivityAt)}</span> },
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>
      <AgentForm agent={editing} onClose={() => setEditing(null)} onSaved={reload} />
      <AgentDetail id={viewing} onClose={() => setViewing(null)} onEdit={(a) => { setViewing(null); setEditing(a); }} onChanged={reload} />
    </div>
  );
}

function AgentDetail({ id, onClose, onEdit, onChanged }) {
  const { eventId } = useApp();
  const { can } = useAuth();
  const { data, error, reload } = useApi(id ? `/agents/${id}` : null, { event: eventId }, { enabled: !!id });
  const { run, pending } = useAction();
  const [login, setLogin] = useState(null);

  const toggle = async () => {
    const status = data.status === 'active' ? 'inactive' : 'active';
    if (!window.confirm(`${status === 'active' ? 'Activate' : 'Deactivate'} ${data.fullName}? ${data.user ? 'Their login will be updated to match.' : ''}`)) return;
    await run(() => api.patch(`/agents/${id}/status`, { status }), { success: `Agent ${status === 'active' ? 'activated' : 'deactivated'}` });
    reload();
    onChanged();
  };

  const createLogin = async () => {
    await run(() => api.post('/users', { name: data.fullName, email: login.email, password: login.password, role: 'field_observer', agent: id }), { success: 'Observer login created' });
    setLogin(null);
    reload();
    onChanged();
  };

  return (
    <>
      <Modal
        open={!!id && !login}
        onClose={onClose}
        size="lg"
        title={data?.fullName || 'Field agent'}
        subtitle={data ? `${data.agentRef} · ${data.type === 'supervisor' ? 'Operational supervisor' : 'Authorised field observer'}` : ''}
        footer={
          data &&
          can('agents:manage') && (
            <>
              {can('users:manage') && data.type === 'observer' && !data.user && data.pollingUnit && (
                <Button variant="secondary" icon={KeyRound} onClick={() => setLogin({ email: data.email && data.email !== '(restricted)' ? data.email : '', password: '' })}>Create login</Button>
              )}
              <Button variant="secondary" icon={Power} loading={pending} onClick={toggle}>{data.status === 'active' ? 'Deactivate' : 'Activate'}</Button>
              <Button icon={Pencil} onClick={() => onEdit(data)}>Edit</Button>
            </>
          )
        }
      >
        {error ? <ErrorState error={error} /> : !data ? <Spinner /> : (
          <div className="space-y-5">
            <KeyValue
              cols={3}
              items={[
                ['Agent reference', <Mono key="r">{data.agentRef}</Mono>],
                ['Account status', <Badge key="s" tone={data.status === 'active' ? 'green' : 'red'}>{data.status}</Badge>],
                ['Check-in (selected event)', data.checkedInAt ? <span key="c" className="flex items-center gap-1 text-brand-700"><UserCheck className="h-4 w-4" /> {fmtDateTime(data.checkedInAt)}</span> : 'Not checked in'],
                ['LGA', data.lga?.name],
                ['Ward', data.ward?.name],
                ['Polling unit', data.pollingUnit ? `${data.pollingUnit.code} — ${data.pollingUnit.name}` : '—'],
                ['Phone', data.phone],
                ['Email', data.email],
                ['Supervisor', data.supervisor ? `${data.supervisor.fullName} (${data.supervisor.agentRef})` : '—'],
                ['Platform login', data.user ? `${data.user.email} (${data.user.status})` : 'No login'],
                ['Last activity', fmtDateTime(data.lastActivityAt)],
                ['Record', data.isDemo ? 'Demonstration identity' : 'Registered record'],
              ]}
            />
            <div>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Submission history</h4>
              <div className="overflow-hidden rounded-lg border border-line">
                <Table
                  dense
                  rows={data.reports}
                  empty={<EmptyState title="No submissions" />}
                  columns={[
                    { label: 'Reference', render: (r) => <Link to={`/reports/${r._id}`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">{r.reference}</Link> },
                    { label: 'Event', render: (r) => <span className="block max-w-[200px] truncate">{r.electionEvent?.name}</span> },
                    { label: 'Polling unit', render: (r) => r.pollingUnit?.code },
                    { label: 'Submitted', render: (r) => fmtDateTime(r.submittedAt) },
                    { label: 'Amendments', align: 'right', render: (r) => r.amendments?.length || 0 },
                    { label: 'Status', render: (r) => <StatusBadge map={REPORT_STATUS} value={r.status} /> },
                  ]}
                />
              </div>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        open={!!login}
        onClose={() => setLogin(null)}
        title={`Create observer login — ${data?.fullName}`}
        subtitle="The observer will only be able to report on their assigned polling unit."
        footer={
          <>
            <Button variant="secondary" onClick={() => setLogin(null)}>Cancel</Button>
            <Button onClick={createLogin} loading={pending} disabled={!login?.email || (login?.password || '').length < 8}>Create login</Button>
          </>
        }
      >
        {login && (
          <div className="grid gap-4">
            <Field label="Login email" required><Input type="email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} /></Field>
            <Field label="Temporary password" required hint="Minimum 8 characters. Share securely with the observer."><Input type="text" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
