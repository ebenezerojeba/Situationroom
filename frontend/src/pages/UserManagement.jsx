import { useEffect, useState } from 'react';
import { Plus, Pencil, Power, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions, useWardOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Table, Pagination, Button, Modal, Field, Input, Select, SearchInput, Badge, Notice } from '../components/ui';
import { fmtDateTime, timeAgo } from '../utils/format';

export default function UserManagement() {
  const { meta } = useApp();
  const { can, user: me } = useAuth();
  const [f, setF] = useState({ role: '', status: '', q: '' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const { run, pending } = useAction();
  useEffect(() => setPage(1), [f]);
  const { data, error, loading, reload } = useApi('/users', { ...f, page, limit: 25 });
  const roles = meta?.roles || [];

  const toggle = async (u) => {
    const status = u.status === 'active' ? 'inactive' : 'active';
    if (!window.confirm(`${status === 'active' ? 'Activate' : 'Deactivate'} ${u.name}?`)) return;
    await run(() => api.patch(`/users/${u._id}/status`, { status }), { success: `User ${status === 'active' ? 'activated' : 'deactivated'}` });
    reload();
  };
  const manageable = (u) => can('users:manage') && (me.role === 'super_admin' || u.role !== 'super_admin');

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="User Management"
        subtitle="Platform accounts and role-based access. Permissions are enforced on the server for every request."
        actions={can('users:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Create user</Button>}
      />
      {data?.byRole && (
        <div className="mb-5 flex flex-wrap gap-2">
          {roles.map((r) => (
            <button key={r.value} onClick={() => setF({ ...f, role: f.role === r.value ? '' : r.value })} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${f.role === r.value ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-line hover:bg-slate-50'}`}>
              {r.label} <span className="opacity-70 tabular">{data.byRole[r.value] || 0}</span>
            </button>
          ))}
        </div>
      )}
      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-line p-4">
          <SearchInput value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Name or email…" className="w-72" />
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} placeholder="Any status" options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} className="w-40" />
        </div>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            loading={loading}
            rows={data?.items}
            columns={[
              { label: 'Name', render: (u) => <span className="font-semibold text-ink">{u.name}</span> },
              { label: 'Email', key: 'email' },
              { label: 'Role', render: (u) => <Badge tone="green">{u.roleLabel}</Badge> },
              { label: 'Assignment', render: (u) => <span className="text-xs">{u.agent ? `Agent ${u.agent.agentRef}` : u.assignedWard ? `${u.assignedWard.name}` : u.assignedLga ? `${u.assignedLga.name} LGA` : 'State-wide'}</span> },
              { label: 'Status', render: (u) => <Badge tone={u.status === 'active' ? 'green' : 'red'}>{u.status}</Badge> },
              { label: 'Last sign-in', render: (u) => <span className="text-xs">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : 'Never'}</span> },
              { label: 'Last activity', render: (u) => <span className="text-xs text-muted">{timeAgo(u.lastActivityAt)}</span> },
              {
                label: '',
                render: (u) =>
                  manageable(u) && (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(u)} aria-label="Edit" />
                      <Button size="sm" variant="ghost" icon={KeyRound} onClick={() => setResetting(u)} aria-label="Reset password" />
                      {u._id !== me._id && <Button size="sm" variant="ghost" icon={Power} loading={pending} onClick={() => toggle(u)} aria-label="Toggle status" />}
                    </div>
                  ),
              },
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>
      <UserForm user={editing} roles={roles} onClose={() => setEditing(null)} onSaved={reload} />
      <ResetPassword user={resetting} onClose={() => setResetting(null)} />
    </div>
  );
}

function UserForm({ user, roles, onClose, onSaved }) {
  const { user: me } = useAuth();
  const lgas = useLgaOptions();
  const [form, setForm] = useState({});
  const wards = useWardOptions(form.assignedLga);
  const [agents, setAgents] = useState([]);
  const { run, pending } = useAction();
  const isEdit = !!user?._id;

  useEffect(() => {
    if (user) setForm({ name: user.name || '', email: user.email || '', password: '', role: user.role || 'viewer', assignedLga: user.assignedLga?._id || '', assignedWard: user.assignedWard?._id || '', agent: user.agent?._id || '' });
  }, [user]);
  useEffect(() => {
    if (!isEdit && form.role === 'field_observer' && form.assignedLga) {
      api.get('/agents', { lga: form.assignedLga, type: 'observer', limit: 200 }).then((d) => setAgents(d.items.filter((a) => !a.hasLogin && a.pollingUnit))).catch(() => setAgents([]));
    }
  }, [form.role, form.assignedLga, isEdit]);

  const save = async () => {
    const body = { name: form.name, role: form.role, assignedLga: form.assignedLga || null, assignedWard: form.assignedWard || null };
    if (!isEdit) Object.assign(body, { email: form.email, password: form.password, agent: form.agent || null });
    await run(() => (isEdit ? api.patch(`/users/${user._id}`, body) : api.post('/users', body)), { success: isEdit ? 'User updated' : 'User created' });
    onSaved();
    onClose();
  };
  const roleOptions = roles.filter((r) => me.role === 'super_admin' || r.value !== 'super_admin').filter((r) => !isEdit || r.value !== 'field_observer' || user.role === 'field_observer');

  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title={isEdit ? `Edit ${user.name}` : 'Create user'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={pending} disabled={!form.name || (!isEdit && (!form.email || (form.password || '').length < 8))}>Save</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required><Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Email" required><Input type="email" value={form.email || ''} disabled={isEdit} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        {!isEdit && <Field label="Temporary password" required hint="Minimum 8 characters"><Input value={form.password || ''} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
        <Field label="Role" required>
          <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value, assignedWard: '', agent: '' })} options={roleOptions} disabled={isEdit && user.role === 'field_observer'} />
        </Field>
        {['lga_coordinator', 'ward_coordinator', 'field_observer'].includes(form.role) && (
          <Field label="LGA" required><Select value={form.assignedLga} onChange={(e) => setForm({ ...form, assignedLga: e.target.value, assignedWard: '', agent: '' })} placeholder="Select LGA" options={lgas} disabled={isEdit && form.role === 'field_observer'} /></Field>
        )}
        {form.role === 'ward_coordinator' && (
          <Field label="Ward" required><Select value={form.assignedWard} onChange={(e) => setForm({ ...form, assignedWard: e.target.value })} placeholder="Select ward" options={wards} /></Field>
        )}
        {form.role === 'field_observer' && !isEdit && (
          <Field label="Linked field agent" required className="sm:col-span-2" hint="Only registered observers with an assigned polling unit and no existing login are listed.">
            <Select value={form.agent} onChange={(e) => setForm({ ...form, agent: e.target.value })} placeholder="Select field agent" options={agents.map((a) => ({ value: a._id, label: `${a.agentRef} — ${a.fullName} (${a.pollingUnit?.code})` }))} />
          </Field>
        )}
      </div>
      {form.role === 'field_observer' && <Notice tone="slate" className="mt-4">Field observers can only submit reports for the polling unit assigned to their agent record.</Notice>}
    </Modal>
  );
}

function ResetPassword({ user, onClose }) {
  const [password, setPassword] = useState('');
  const { run, pending } = useAction();
  useEffect(() => setPassword(''), [user]);
  return (
    <Modal
      open={!!user}
      onClose={onClose}
      size="sm"
      title={`Reset password — ${user?.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={pending} disabled={password.length < 8} onClick={async () => { await run(() => api.post(`/users/${user._id}/reset-password`, { password }), { success: 'Password reset' }); onClose(); }}>Reset</Button>
        </>
      }
    >
      <Field label="New temporary password" hint="Minimum 8 characters. Share it securely."><Input value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
    </Modal>
  );
}
