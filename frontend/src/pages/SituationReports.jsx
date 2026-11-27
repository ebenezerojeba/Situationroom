import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileBarChart, Plus, FileDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Table, Pagination, Button, Modal, Field, Input, Select, Mono, Badge, Notice } from '../components/ui';
import { fmtDateTime, fmtPct, fmtNum } from '../utils/format';

export default function SituationReports() {
  const { can, user } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  const { data, error, loading, reload } = useApi('/situation-reports', { page, limit: 20 });

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="Situation Reports"
        subtitle="Executive situation reports generated from a point-in-time database snapshot, with PDF, CSV and printable outputs."
        actions={can('sitreps:generate') && <Button icon={Plus} onClick={() => setOpen(true)}>Generate situation report</Button>}
      />
      {user.role === 'ward_coordinator' && <Notice tone="slate" className="mb-5">Situation reports are prepared at state or LGA level and are not available to ward-level accounts.</Notice>}
      <Card bodyClass="p-0" title="Generated reports" icon={FileBarChart}>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            loading={loading}
            rows={data?.items}
            onRowClick={(r) => navigate(`/situation-reports/${r._id}`)}
            columns={[
              { label: 'Reference', render: (r) => <Mono className="text-ink">{r.reference}</Mono> },
              { label: 'Title', render: (r) => <span className="flex items-center gap-2 font-medium text-ink">{r.title} {r.containsDemoData && <Badge tone="gold">Demo data</Badge>}</span> },
              { label: 'Election event', render: (r) => <span className="block max-w-[220px] truncate">{r.electionEvent?.name}</span> },
              { label: 'Coverage', render: (r) => r.lga?.name ? `${r.lga.name} LGA` : 'Lagos State' },
              { label: 'PU coverage', align: 'right', render: (r) => fmtPct(r.snapshot?.overview?.coveragePct) },
              { label: 'Reports', align: 'right', render: (r) => fmtNum(r.snapshot?.overview?.reportsReceived) },
              { label: 'Prepared by', key: 'preparedByName' },
              { label: 'Generated', render: (r) => fmtDateTime(r.createdAt) },
              {
                label: '',
                render: (r) => (
                  <Button size="sm" variant="ghost" icon={FileDown} loading={pending} onClick={(e) => { e.stopPropagation(); run(() => api.download(`/situation-reports/${r._id}/pdf`, {}, `${r.reference}.pdf`)); }}>
                    PDF
                  </Button>
                ),
              },
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>
      <GenerateModal open={open} onClose={() => setOpen(false)} onDone={(sr) => navigate(`/situation-reports/${sr._id}`)} />
    </div>
  );
}

function GenerateModal({ open, onClose, onDone }) {
  const { event } = useApp();
  const { user } = useAuth();
  const lgas = useLgaOptions();
  const [form, setForm] = useState({ title: '', lga: '', periodStart: '', periodEnd: '' });
  const { run, pending } = useAction();
  const lockedLga = user.role === 'lga_coordinator';

  const generate = async () => {
    const body = {
      electionEvent: event?._id,
      title: form.title || undefined,
      lga: lockedLga ? undefined : form.lga || undefined,
      periodStart: form.periodStart ? new Date(form.periodStart).toISOString() : undefined,
      periodEnd: form.periodEnd ? new Date(form.periodEnd).toISOString() : undefined,
    };
    const sr = await run(() => api.post('/situation-reports', body), { success: 'Situation report generated' });
    onClose();
    onDone(sr);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate situation report"
      subtitle={`Election event: ${event?.name || '—'}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon={FileBarChart} onClick={generate} loading={pending}>Generate</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Report title" className="sm:col-span-2" hint="Defaults to “Situation Report — Lagos State”">
          <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Situation Report No. 3 — Midday" />
        </Field>
        <Field label="Coverage area" className="sm:col-span-2">
          {lockedLga ? (
            <Input disabled value={`${user.assignedLga?.name} LGA (your authorised area)`} />
          ) : (
            <Select value={form.lga} onChange={(e) => setForm({ ...form, lga: e.target.value })} placeholder="Lagos State — all 20 LGAs" options={lgas} />
          )}
        </Field>
        <Field label="Reporting period start" hint="Optional"><Input type="datetime-local" value={form.periodStart} onChange={(e) => setForm({ ...form, periodStart: e.target.value })} /></Field>
        <Field label="Reporting period end" hint="Defaults to now"><Input type="datetime-local" value={form.periodEnd} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} /></Field>
      </div>
      <Notice tone="slate" className="mt-4">The report captures a snapshot of database figures at generation time and is attributed to you as the preparer.</Notice>
    </Modal>
  );
}
