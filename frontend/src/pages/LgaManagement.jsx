import { useState } from 'react';
import { Landmark, MapPin, Pencil } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Spinner, Table, ProgressBar, Modal, Button, Field, Input, Select, Mono, Notice, SearchInput, Badge } from '../components/ui';
import { fmtNum, fmtPct } from '../utils/format';
import PrintSheetsButton from '../components/PrintSheetsButton';

export default function LgaManagement() {
  const { eventId } = useApp();
  const { can } = useAuth();
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const { data, error, reload } = useApi('/lgas', { event: eventId }, { refreshOn: ['stats:changed'], enabled: !!eventId });
  const detail = useApi(selected ? `/lgas/${selected._id}` : null, { event: eventId }, { enabled: !!selected, refreshOn: ['stats:changed'] });

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Spinner />;

  const rows = data.items.filter((l) => !q || l.name.toLowerCase().includes(q.toLowerCase()) || l.code.toLowerCase().includes(q.toLowerCase()));
  const totals = data.items.reduce((a, l) => ({ wards: a.wards + l.wards, pus: a.pus + (l.stats?.pollingUnits || 0) }), { wards: 0, pus: 0 });

  return (
    <div>
      <PageHeader
        eyebrow="Administrative structure"
        title="LGA Management"
        subtitle={`Lagos State → ${data.items.length} Local Government Areas → ${fmtNum(totals.wards)} wards → ${fmtNum(totals.pus)} polling units.`}
      />
      <Notice tone="slate" className="mb-5" icon={MapPin}>
        The 20 statutory LGAs are fixed. INEC codes (24-01 to 24-20) follow the INEC delimitation; short platform codes are internal references. Map reference points are approximate unless marked verified. Wards and polling units are managed under Ward Management and the Polling Unit Directory, or imported from verified datasets in System Settings.
      </Notice>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Local Government Areas" icon={Landmark} bodyClass="p-0" actions={<SearchInput value={q} onChange={setQ} placeholder="Filter LGAs…" className="w-48" />}>
          <Table
            rows={rows}
            onRowClick={setSelected}
            rowClass={(r) => (selected?._id === r._id ? 'bg-brand-50/60' : '')}
            columns={[
              { label: 'LGA', render: (l) => <span className="font-semibold text-ink">{l.name}</span> },
              { label: 'Code', render: (l) => <Mono>{l.code}</Mono> },
              { label: 'INEC code', render: (l) => <Mono>{l.inecCode || '—'}</Mono> },
              { label: 'Wards', key: 'wards', align: 'right' },
              { label: 'Polling units', align: 'right', render: (l) => fmtNum(l.stats?.pollingUnits) },
              { label: 'Agents', align: 'right', render: (l) => fmtNum(l.stats?.agents) },
              { label: 'Reports', align: 'right', render: (l) => fmtNum(l.stats?.reports) },
              {
                label: 'Coverage',
                render: (l) => (
                  <div className="flex w-32 items-center gap-2">
                    <ProgressBar value={l.stats?.coveragePct} tone={l.stats?.coveragePct < 40 ? 'red' : l.stats?.coveragePct < 65 ? 'gold' : 'brand'} />
                    <span className="w-11 text-right text-xs font-semibold tabular">{fmtPct(l.stats?.coveragePct)}</span>
                  </div>
                ),
              },
              { label: 'Open inc.', align: 'right', render: (l) => (l.stats?.openIncidents ? <span className="font-semibold text-orange-700">{l.stats.openIncidents}</span> : 0) },
              ...(can('geo:manage')
                ? [{ label: '', render: (l) => <Button size="sm" variant="ghost" icon={Pencil} onClick={(e) => { e.stopPropagation(); setEditing(l); }} aria-label="Edit reference point" /> }]
                : []),
            ]}
          />
        </Card>
        <Card title={selected ? `${selected.name} LGA — wards` : 'LGA detail'} bodyClass="p-0" actions={selected && <PrintSheetsButton lga={selected._id} size="sm" label="Print LGA report sheets" />}>
          {!selected ? (
            <div className="p-6 text-sm text-muted">Select an LGA to view its wards and ward-level reporting coverage.</div>
          ) : detail.error ? (
            <div className="p-4"><ErrorState error={detail.error} /></div>
          ) : !detail.data ? (
            <Spinner />
          ) : (
            <>
              <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3 text-xs">
                <Badge tone="green">Code {detail.data.code}</Badge>
                <Badge tone="slate">
                  Reference point: {detail.data.referencePoint?.lat?.toFixed(4)}, {detail.data.referencePoint?.lng?.toFixed(4)} ({detail.data.referencePoint?.source})
                </Badge>
              </div>
              <Table
                dense
                rows={detail.data.wards}
                columns={[
                  { label: 'Ward', render: (w) => <span className="font-medium text-ink">{w.name}</span> },
                  { label: 'PUs', key: 'pollingUnits', align: 'right' },
                  { label: 'Reporting', key: 'reporting', align: 'right' },
                  { label: 'Verified', key: 'verified', align: 'right' },
                  { label: 'Coverage', align: 'right', render: (w) => fmtPct(w.coveragePct) },
                ]}
              />
            </>
          )}
        </Card>
      </div>
      <EditLgaModal lga={editing} onClose={() => setEditing(null)} onSaved={reload} />
    </div>
  );
}

function EditLgaModal({ lga, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const { run, pending } = useAction();
  if (lga && (!form || form.id !== lga._id)) {
    setForm({ id: lga._id, lat: lga.referencePoint?.lat ?? '', lng: lga.referencePoint?.lng ?? '', source: lga.referencePoint?.source || 'approximate' });
  }
  const save = async () => {
    await run(() => api.patch(`/lgas/${lga._id}`, { referencePoint: { lat: Number(form.lat), lng: Number(form.lng), source: form.source } }), { success: 'Reference point updated' });
    onSaved();
    onClose();
  };
  return (
    <Modal
      open={!!lga}
      onClose={onClose}
      title={`Edit map reference point — ${lga?.name}`}
      subtitle="Used only for the LGA-level marker on the monitoring map"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={pending}>Save</Button>
        </>
      }
    >
      {form && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Latitude"><Input type="number" step="0.0001" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} /></Field>
          <Field label="Longitude"><Input type="number" step="0.0001" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} /></Field>
          <Field label="Source">
            <Select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} options={[{ value: 'approximate', label: 'Approximate' }, { value: 'verified', label: 'Verified' }]} />
          </Field>
        </div>
      )}
    </Modal>
  );
}
