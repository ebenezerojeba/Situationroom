import { useEffect, useState } from 'react';
import { Plus, Download, Pencil, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions, useWardOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Table, Pagination, Modal, Button, Field, Input, Select, Mono, SearchInput, DemoTag, Checkbox, cx } from '../components/ui';
import PollingUnitDetail, { PuStatusBadge } from '../components/PollingUnitDetail';
import PrintSheetsButton from '../components/PrintSheetsButton';
import { PU_STATUS, fmtDateTime, fmtNum } from '../utils/format';

export default function PollingUnitDirectory() {
  const { eventId } = useApp();
  const { can } = useAuth();
  const lgas = useLgaOptions();
  const [f, setF] = useState({ lga: '', ward: '', status: '', q: '' });
  const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(null);
  const wards = useWardOptions(f.lga);
  const { run, pending } = useAction();

  useEffect(() => {
    const t = setTimeout(() => setDq(f.q), 300);
    return () => clearTimeout(t);
  }, [f.q]);
  useEffect(() => setPage(1), [f.lga, f.ward, f.status, dq]);

  const params = { event: eventId, lga: f.lga, ward: f.ward, status: f.status, q: dq };
  const { data, error, loading, reload } = useApi('/polling-units', { ...params, page, limit: 25 }, { refreshOn: ['pu:status'], enabled: !!eventId });

  return (
    <div>
      <PageHeader
        eyebrow="Administrative structure"
        title="Polling Unit Directory"
        subtitle="Searchable directory of polling units with their reporting status for the selected election event."
        actions={
          <>
            <Button variant="secondary" icon={Download} loading={pending} onClick={() => run(() => api.download('/polling-units/export.csv', params, 'polling-units.csv'))}>
              Export CSV
            </Button>
            {f.ward || f.lga ? (
              <PrintSheetsButton ward={f.ward || undefined} lga={f.ward ? undefined : f.lga} label={f.ward ? 'Print ward report sheets' : 'Print LGA report sheets'} />
            ) : (
              <PrintSheetsButton blank label="Print blank report sheet" />
            )}
            {can('geo:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Add polling unit</Button>}
          </>
        }
      />

      {data?.summary && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Object.entries(PU_STATUS).map(([k, v]) => (
            <button
              key={k}
              onClick={() => setF({ ...f, status: f.status === k ? '' : k })}
              className={cx('rounded-xl border bg-white p-4 text-left shadow-card transition hover:border-brand-200', f.status === k ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-line')}
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: v.color }} /> {v.label}
              </div>
              <div className="mt-1.5 text-2xl font-extrabold tabular" style={{ color: v.color }}>{fmtNum(data.summary[k])}</div>
            </button>
          ))}
        </div>
      )}

      <Card bodyClass="p-0">
        <div className="grid gap-2 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
          <SearchInput value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Search by PU code or name…" />
          <Select value={f.lga} onChange={(e) => setF({ ...f, lga: e.target.value, ward: '' })} placeholder="All LGAs" options={lgas} />
          <Select value={f.ward} onChange={(e) => setF({ ...f, ward: e.target.value })} placeholder={f.lga ? 'All wards' : 'Select an LGA first'} options={wards} disabled={!f.lga} />
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} placeholder="All reporting statuses" options={Object.entries(PU_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
        </div>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            loading={loading}
            rows={data?.items}
            onRowClick={(p) => setOpen(p._id)}
            columns={[
              { label: 'PU code', render: (p) => <span className="flex items-center gap-1.5"><Mono className="text-ink">{p.code}</Mono>{p.isDemo && <DemoTag />}</span> },
              { label: 'Polling unit', render: (p) => <span className="block max-w-[280px] truncate font-medium text-ink">{p.name}</span> },
              { label: 'Ward', render: (p) => p.ward?.name },
              { label: 'LGA', render: (p) => p.lga?.name },
              { label: 'Reporting status', render: (p) => <PuStatusBadge status={p.reporting.status} /> },
              { label: 'Reports', align: 'right', render: (p) => p.reporting.reports },
              { label: 'Last report', render: (p) => fmtDateTime(p.reporting.lastReportAt) },
              { label: 'Map', render: (p) => (p.location?.verified ? <MapPin className="h-4 w-4 text-brand-600" /> : <span className="text-xs text-slate-400">—</span>) },
              ...(can('geo:manage') ? [{ label: '', render: (p) => <Button size="sm" variant="ghost" icon={Pencil} onClick={(e) => { e.stopPropagation(); setEditing(p); }} aria-label="Edit" /> }] : []),
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>

      <PollingUnitDetail id={open} onClose={() => setOpen(null)} />
      <PuForm pu={editing} lgas={lgas} onClose={() => setEditing(null)} onSaved={reload} />
    </div>
  );
}

function PuForm({ pu, lgas, onClose, onSaved }) {
  const [form, setForm] = useState({});
  const wards = useWardOptions(form.lga);
  const { run, pending } = useAction();
  useEffect(() => {
    if (pu)
      setForm({
        name: pu.name || '', code: pu.code || '', address: pu.address || '',
        lga: pu.lga?._id || '', ward: pu.ward?._id || '',
        lat: pu.location?.lat ?? '', lng: pu.location?.lng ?? '', verified: !!pu.location?.verified,
      });
  }, [pu]);
  const isEdit = !!pu?._id;
  const save = async () => {
    const body = {
      name: form.name, code: form.code, address: form.address, ward: form.ward,
      location: form.lat !== '' && form.lng !== '' ? { lat: Number(form.lat), lng: Number(form.lng), verified: form.verified } : { verified: false },
    };
    await run(() => (isEdit ? api.patch(`/polling-units/${pu._id}`, body) : api.post('/polling-units', body)), { success: isEdit ? 'Polling unit updated' : 'Polling unit created' });
    onSaved();
    onClose();
  };
  return (
    <Modal
      open={!!pu}
      onClose={onClose}
      title={isEdit ? `Edit ${pu.code}` : 'Add polling unit'}
      subtitle="Enter details from verified records only. Do not estimate coordinates."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={pending} disabled={!form.name || !form.code || !form.ward}>Save</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="LGA" required><Select value={form.lga} onChange={(e) => setForm({ ...form, lga: e.target.value, ward: '' })} placeholder="Select LGA" options={lgas} /></Field>
        <Field label="Ward" required><Select value={form.ward} onChange={(e) => setForm({ ...form, ward: e.target.value })} placeholder="Select ward" options={wards} disabled={!form.lga} /></Field>
        <Field label="Polling-unit code" required><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
        <Field label="Polling-unit name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <Field label="Latitude" hint="Leave blank if not verified"><Input type="number" step="0.000001" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} /></Field>
        <Field label="Longitude"><Input type="number" step="0.000001" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} /></Field>
        <div className="sm:col-span-2">
          <Checkbox checked={form.verified} onChange={(v) => setForm({ ...form, verified: v })} label="Coordinates are verified" description="Only verified coordinates are plotted on the monitoring map." />
        </div>
      </div>
    </Modal>
  );
}
