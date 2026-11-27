import { useEffect, useRef, useState } from 'react';
import { Settings, CalendarClock, Upload, Database, Lock, RotateCcw, Plus, FileDown, CheckCircle2, AlertTriangle, Eye } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { invalidateGeoCache } from '../hooks/useGeoOptions';
import { Card, PageHeader, Button, Field, Input, Select, Textarea, Checkbox, Table, Tabs, Modal, Badge, Notice, Mono, Pagination, SearchInput, ErrorState, KeyValue } from '../components/ui';
import { fmtDate, fmtNum } from '../utils/format';

export default function SystemSettings() {
  const { can } = useAuth();
  const [tab, setTab] = useState('general');
  const tabs = [
    { value: 'general', label: 'General' },
    { value: 'events', label: 'Election events' },
    ...(can('geo:import', 'membership:import') ? [{ value: 'imports', label: 'Data imports' }] : []),
    ...(can('membership:view') ? [{ value: 'membership', label: 'Membership register' }] : []),
    ...(can('demo:reset') ? [{ value: 'demo', label: 'Demonstration' }] : []),
  ];
  return (
    <div>
      <PageHeader eyebrow="Administration" title="System Settings" subtitle="Platform configuration, election events, verified data imports and the demonstration environment." />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'general' && <General />}
      {tab === 'events' && <Events />}
      {tab === 'imports' && <Imports />}
      {tab === 'membership' && <Membership />}
      {tab === 'demo' && <Demo />}
    </div>
  );
}

function General() {
  const { meta, loadMeta } = useApp();
  const { can } = useAuth();
  const [form, setForm] = useState(null);
  const { run, pending } = useAction();
  useEffect(() => {
    if (meta) setForm({ ...meta.settings, activeElectionEvent: meta.activeEventId || '' });
  }, [meta]);
  if (!form) return null;
  const readOnly = !can('settings:manage');
  const save = async () => {
    await run(() => api.put('/settings', {
      activeElectionEvent: form.activeElectionEvent || null,
      situationRoomTitle: form.situationRoomTitle,
      notifyOnNewReport: !!form.notifyOnNewReport,
      requireVerificationChecklist: !!form.requireVerificationChecklist,
      operationalNotice: form.operationalNotice,
    }), { success: 'Settings saved' });
    loadMeta();
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <Card title="Operational configuration" icon={Settings} footer={!readOnly && <div className="flex justify-end"><Button onClick={save} loading={pending}>Save settings</Button></div>}>
        <fieldset disabled={readOnly} className="grid gap-4">
          <Field label="Default election event" hint="Used when users have not selected an event">
            <Select value={form.activeElectionEvent} onChange={(e) => setForm({ ...form, activeElectionEvent: e.target.value })} options={meta.events.map((e) => ({ value: e._id, label: e.name }))} />
          </Field>
          <Field label="Situation room title"><Input value={form.situationRoomTitle || ''} onChange={(e) => setForm({ ...form, situationRoomTitle: e.target.value })} /></Field>
          <Field label="Operational notice" hint="Shown as a banner to all operations users. Leave blank to hide.">
            <Textarea value={form.operationalNotice || ''} onChange={(e) => setForm({ ...form, operationalNotice: e.target.value })} maxLength={500} />
          </Field>
          <Checkbox checked={form.notifyOnNewReport} onChange={(v) => setForm({ ...form, notifyOnNewReport: v })} label="Notify administrators and verification officers of new reports" />
          <Checkbox checked={form.requireVerificationChecklist} onChange={(v) => setForm({ ...form, requireVerificationChecklist: v })} label="Require reviewer checklist before a report can be verified" />
        </fieldset>
        {readOnly && <Notice tone="slate" className="mt-4">Only a Super Admin can change system settings.</Notice>}
      </Card>
      <Card title="Environment" icon={Database}>
        <KeyValue
          cols={1}
          items={[
            ['Mode', meta.demoMode ? <Badge key="m" tone="gold">Demonstration environment</Badge> : <Badge key="m" tone="green">Operational</Badge>],
            ['Database', meta.inMemoryDatabase ? 'In-memory (development only — not persisted)' : 'MongoDB (persistent)'],
            ['Election events configured', meta.events.length],
            ['Branding', 'APC Lagos institutional theme. Official logo loads from frontend/src/assets/brand when supplied.'],
          ]}
        />
      </Card>
    </div>
  );
}

function Events() {
  const { meta, loadMeta } = useApp();
  const { can } = useAuth();
  const [editing, setEditing] = useState(null);
  const { run, pending } = useAction();
  const save = async () => {
    const body = { name: editing.name, type: editing.type, date: new Date(editing.date).toISOString(), status: editing.status, description: editing.description };
    await run(() => (editing._id ? api.patch(`/events/${editing._id}`, body) : api.post('/events', body)), { success: 'Election event saved' });
    setEditing(null);
    loadMeta();
  };
  return (
    <Card title="Election events" icon={CalendarClock} bodyClass="p-0" actions={can('events:manage') && <Button size="sm" icon={Plus} onClick={() => setEditing({ name: '', type: 'General', date: new Date().toISOString().slice(0, 10), status: 'upcoming', description: '' })}>New event</Button>}>
      <Table
        rows={meta?.events || []}
        columns={[
          { label: 'Event', render: (e) => <span className="flex items-center gap-2 font-semibold text-ink">{e.name} {e.isDemo && <Badge tone="gold">Demo</Badge>} {e._id === meta.activeEventId && <Badge tone="green">Default</Badge>}</span> },
          { label: 'Type', key: 'type' },
          { label: 'Date', render: (e) => fmtDate(e.date) },
          { label: 'Status', render: (e) => <Badge tone={e.status === 'active' ? 'green' : e.status === 'closed' ? 'slate' : 'blue'}>{e.status}</Badge> },
          { label: '', render: (e) => can('events:manage') && <Button size="sm" variant="ghost" onClick={() => setEditing({ ...e, date: e.date.slice(0, 10) })}>Edit</Button> },
        ]}
      />
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?._id ? 'Edit election event' : 'New election event'} footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={save} loading={pending} disabled={!editing?.name || editing?.name.length < 3}>Save</Button></>}>
        {editing && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Event name" required className="sm:col-span-2"><Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label="Type"><Input value={editing.type || ''} onChange={(e) => setEditing({ ...editing, type: e.target.value })} /></Field>
            <Field label="Date" required><Input type="date" value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} /></Field>
            <Field label="Status"><Select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'active', label: 'Active' }, { value: 'closed', label: 'Closed (no further reports)' }]} /></Field>
            <Field label="Description" className="sm:col-span-2"><Textarea value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

const IMPORT_TYPES = [
  { value: 'lgas', label: 'LGA records', perm: 'geo:import', desc: 'Only the 20 statutory Lagos LGAs are accepted.' },
  { value: 'wards', label: 'Ward records', perm: 'geo:import', desc: 'LGA, ward name and ward code.' },
  { value: 'polling-units', label: 'Polling-unit records', perm: 'geo:import', desc: 'Ward code, PU code, name; coordinates only if verified.' },
  { value: 'agents', label: 'Authorised field agents', perm: 'geo:import', desc: 'Name, LGA, PU code and contact details.' },
  { value: 'membership', label: 'Party membership register', perm: 'membership:import', desc: 'Restricted. Super Admin only. Stored separately from operational data.' },
];

function Imports() {
  const { can } = useAuth();
  const types = IMPORT_TYPES.filter((t) => can(t.perm));
  const [type, setType] = useState(types[0]?.value);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const inputRef = useRef();
  const { run, pending } = useAction();

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    if (inputRef.current) inputRef.current.value = '';
  };
  const analyse = async () => setPreview(await run(() => api.upload(`/imports/${type}`, file, { dryRun: 'true' })));
  const commit = async () => {
    const r = await run(() => api.upload(`/imports/${type}`, file, { dryRun: 'false' }), { success: 'Import completed' });
    setResult(r);
    setPreview(null);
    invalidateGeoCache();
  };
  const def = IMPORT_TYPES.find((t) => t.value === type);

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
      <Card title="Import dataset" icon={Upload}>
        <div className="space-y-4">
          <Field label="Dataset type">
            <Select value={type} onChange={(e) => { setType(e.target.value); reset(); }} options={types} />
          </Field>
          <p className="text-xs text-muted">{def?.desc}</p>
          <Button variant="secondary" size="sm" icon={FileDown} onClick={() => run(() => api.download(`/imports/${type}/template`, {}, `${type}-template.csv`))}>Download CSV template</Button>
          <Field label="File (.csv or .xlsx, max 10 MB)">
            <input ref={inputRef} type="file" accept=".csv,.xlsx" onChange={(e) => { setFile(e.target.files[0] || null); setPreview(null); setResult(null); }} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100" />
          </Field>
          <Button onClick={analyse} loading={pending} disabled={!file}>Validate &amp; preview</Button>
          <Notice tone="slate">Imports are validated and checked for duplicates (within the file and against existing records) before anything is saved. Use verified source records only — do not import estimated codes or coordinates.</Notice>
          {type === 'membership' && <Notice tone="red" icon={Lock} title="Restricted data">Membership records are visible only to Super Admins, are masked by default, and every access is audited.</Notice>}
        </div>
      </Card>
      <Card title="Validation result" icon={CheckCircle2}>
        {!preview && !result && <div className="text-sm text-muted">Upload a file and run validation to see a preview here.</div>}
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[['Rows', preview.summary.total, 'slate'], ['Valid', preview.summary.valid, 'green'], ['Invalid', preview.summary.invalid, 'red'], ['Duplicates', preview.summary.duplicates, 'gold']].map(([k, v, t]) => (
                <div key={k} className="rounded-lg border border-line p-3 text-center">
                  <div className="text-xl font-extrabold tabular">{fmtNum(v)}</div>
                  <Badge tone={t}>{k}</Badge>
                </div>
              ))}
            </div>
            {preview.invalid.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-bold uppercase text-red-700">Invalid rows (not imported)</div>
                <ul className="max-h-48 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-2 text-xs scroll-thin">
                  {preview.invalid.map((r) => <li key={r.row}><b>Row {r.row}:</b> {r.errors.join('; ')}</li>)}
                </ul>
              </div>
            )}
            {preview.duplicates.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-bold uppercase text-gold-700">Duplicates (skipped)</div>
                <ul className="max-h-40 overflow-y-auto rounded-lg border border-gold-300 bg-gold-50 p-2 text-xs scroll-thin">
                  {preview.duplicates.map((r) => <li key={r.row}><b>Row {r.row}:</b> {r.reason}</li>)}
                </ul>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={reset}>Cancel</Button>
              <Button onClick={commit} loading={pending} disabled={!preview.summary.valid}>Import {fmtNum(preview.summary.valid)} valid row(s)</Button>
            </div>
          </div>
        )}
        {result && (
          <Notice tone="green" icon={CheckCircle2} title="Import complete">
            {fmtNum(result.summary.inserted)} record(s) imported from {result.summary.file}. Batch <Mono>{result.batch}</Mono>. {result.summary.invalid + result.summary.duplicates} row(s) skipped.
          </Notice>
        )}
      </Card>
    </div>
  );
}

function Membership() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [revealed, setRevealed] = useState(null);
  const { run } = useAction();
  const { data, error, loading, reload } = useApi('/membership', { q, page, limit: 25 });
  return (
    <Card title="Party membership register" icon={Lock} subtitle="Restricted — Super Admin only. Contact details masked; every view is audited." bodyClass="p-0">
      <div className="border-b border-line p-4"><SearchInput value={q} onChange={setQ} placeholder="Membership number or name…" className="max-w-sm" /></div>
      {error ? <div className="p-4"><ErrorState error={error} onRetry={reload} /></div> : (
        <Table
          loading={loading}
          rows={data?.items}
          empty={<div className="p-8 text-center text-sm text-muted">No membership records imported. Import the verified register from the Data imports tab.</div>}
          columns={[
            { label: 'Membership no.', render: (m) => <Mono>{m.membershipNumber}</Mono> },
            { label: 'Full name', key: 'fullName' },
            { label: 'LGA', render: (m) => m.lga?.name || '—' },
            { label: 'Ward', key: 'wardName' },
            { label: 'Phone', render: (m) => <span className="font-mono text-xs">{m.phone || '—'}</span> },
            { label: 'Batch', render: (m) => <span className="text-xs text-muted">{m.importBatch}</span> },
            { label: '', render: (m) => <Button size="sm" variant="ghost" icon={Eye} onClick={async () => setRevealed(await run(() => api.get(`/membership/${m._id}`)))}>Reveal</Button> },
          ]}
        />
      )}
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      <Modal open={!!revealed} onClose={() => setRevealed(null)} size="sm" title="Membership record" subtitle="This access has been recorded in the audit log">
        {revealed && <KeyValue cols={1} items={[['Membership number', revealed.membershipNumber], ['Name', revealed.fullName], ['LGA', revealed.lga?.name], ['Ward', revealed.wardName], ['Phone', revealed.phone], ['Gender', revealed.gender]]} />}
      </Modal>
    </Card>
  );
}

function Demo() {
  const { meta } = useApp();
  const { run, pending } = useAction();
  const [confirm, setConfirm] = useState('');
  if (!meta?.demoMode) return <Notice tone="slate">Demonstration mode is disabled in this environment (DEMO_MODE=false).</Notice>;
  return (
    <Card title="Reset demonstration data" icon={RotateCcw}>
      <div className="max-w-2xl space-y-4">
        <p className="text-sm text-ink-soft">
          Removes all demonstration wards, polling units, agents, reports, incidents, verification records, notifications and demo accounts, then reseeds a fresh simulated dataset. Statutory LGAs and any imported (non-demonstration) records are preserved. All users will be signed out.
        </p>
        <p className="text-sm text-ink-soft">The same reset is available from the command line: <Mono>npm run seed:reset</Mono> (in /backend).</p>
        <Field label='Type "RESET" to confirm'><Input value={confirm} onChange={(e) => setConfirm(e.target.value)} className="max-w-xs" /></Field>
        <Button variant="danger" icon={AlertTriangle} loading={pending} disabled={confirm !== 'RESET'} onClick={() => run(() => api.post('/admin/demo/reset'), { success: 'Demonstration data reset — signing out' })}>
          Reset demonstration data
        </Button>
      </div>
    </Card>
  );
}
