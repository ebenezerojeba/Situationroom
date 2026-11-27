import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Table, Pagination, Modal, Button, Field, Input, Select, Mono, SearchInput, DemoTag, Spinner } from '../components/ui';
import { PuStatusBadge } from '../components/PollingUnitDetail';
import PollingUnitDetail from '../components/PollingUnitDetail';
import PrintSheetsButton from '../components/PrintSheetsButton';
import { fmtDateTime } from '../utils/format';

export default function WardManagement() {
  const { can } = useAuth();
  const lgas = useLgaOptions();
  const [lga, setLga] = useState('');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const { run } = useAction();

  useEffect(() => {
    const t = setTimeout(() => setDq(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [lga, dq]);

  const { data, error, loading, reload } = useApi('/wards', { lga, q: dq, page, limit: 25 });

  const remove = async (w) => {
    if (!window.confirm(`Delete ward ${w.name}? This is only possible when it has no polling units.`)) return;
    await run(() => api.del(`/wards/${w._id}`), { success: 'Ward deleted' });
    reload();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Administrative structure"
        title="Ward Management"
        subtitle="Wards under each Lagos LGA, with polling-unit counts and reporting status. Print pre-filled monitor report sheets for any ward."
        actions={can('geo:manage') && <Button icon={Plus} onClick={() => setEditing({})}>Add ward</Button>}
      />
      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-line p-4">
          <Select value={lga} onChange={(e) => setLga(e.target.value)} placeholder="All LGAs" options={lgas} className="w-52" />
          <SearchInput value={q} onChange={setQ} placeholder="Search ward name or code…" className="w-72" />
        </div>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            loading={loading}
            rows={data?.items}
            onRowClick={setViewing}
            columns={[
              { label: 'Ward', render: (w) => <span className="flex items-center gap-1.5 font-semibold text-ink">{w.name} {w.isDemo && <DemoTag />}</span> },
              { label: 'Code', render: (w) => <Mono>{w.code}</Mono> },
              { label: 'LGA', render: (w) => w.lga?.name },
              { label: 'Polling units', key: 'pollingUnits', align: 'right' },
              { label: 'Source', render: (w) => <span className="text-xs text-muted">{w.dataSource}</span> },
              { label: 'Report sheets', render: (w) => <PrintSheetsButton ward={w._id} size="sm" label="Print" /> },
              ...(can('geo:manage')
                ? [{
                    label: '',
                    render: (w) => (
                      <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(w)} aria-label="Edit" />
                        <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(w)} aria-label="Delete" />
                      </div>
                    ),
                  }]
                : []),
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>
      <WardForm ward={editing} lgas={lgas} onClose={() => setEditing(null)} onSaved={reload} />
      <WardDetailModal ward={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}

function WardForm({ ward, lgas, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', code: '', lga: '' });
  const { run, pending } = useAction();
  useEffect(() => {
    if (ward) setForm({ name: ward.name || '', code: ward.code || '', lga: ward.lga?._id || ward.lga || '' });
  }, [ward]);
  const isEdit = !!ward?._id;
  const save = async () => {
    await run(() => (isEdit ? api.patch(`/wards/${ward._id}`, form) : api.post('/wards', form)), { success: isEdit ? 'Ward updated' : 'Ward created' });
    onSaved();
    onClose();
  };
  return (
    <Modal
      open={!!ward}
      onClose={onClose}
      title={isEdit ? 'Edit ward' : 'Add ward'}
      subtitle="Use official ward names and codes from verified records only."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={pending} disabled={!form.name || !form.code || !form.lga}>Save ward</Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="LGA" required><Select value={form.lga} onChange={(e) => setForm({ ...form, lga: e.target.value })} placeholder="Select LGA" options={lgas} /></Field>
        <Field label="Ward name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Ward code" required hint="Unique reference code from the verified source dataset."><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function WardDetailModal({ ward, onClose }) {
  const { eventId } = useApp();
  const [pu, setPu] = useState(null);
  const { data, error } = useApi(ward ? `/wards/${ward._id}` : null, { event: eventId }, { enabled: !!ward, refreshOn: ['pu:status'] });
  return (
    <>
      <Modal
        open={!!ward && !pu}
        onClose={onClose}
        size="lg"
        title={ward?.name}
        subtitle={`${ward?.code} · ${ward?.lga?.name} LGA`}
        footer={ward && <PrintSheetsButton ward={ward._id} label={`Print report sheets for this ward (${data?.pollingUnits?.length ?? '…'})`} variant="primary" />}
      >
        {error ? <ErrorState error={error} /> : !data ? <Spinner /> : (
          <div className="overflow-hidden rounded-lg border border-line">
            <Table
              dense
              rows={data.pollingUnits}
              onRowClick={(p) => setPu(p._id)}
              columns={[
                { label: 'PU code', render: (p) => <Mono>{p.code}</Mono> },
                { label: 'Polling unit', render: (p) => <span className="block max-w-[260px] truncate">{p.name}</span> },
                { label: 'Status', render: (p) => <PuStatusBadge status={p.reporting.status} /> },
                { label: 'Last report', render: (p) => fmtDateTime(p.reporting.lastReportAt) },
              ]}
            />
          </div>
        )}
      </Modal>
      <PollingUnitDetail id={pu} onClose={() => setPu(null)} />
    </>
  );
}
