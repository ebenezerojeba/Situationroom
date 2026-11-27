import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions, useWardOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Table, Pagination, Button, Select, Mono, SearchInput, DemoTag, StatusBadge, Tabs, Input } from '../components/ui';
import { REPORT_STATUS, BVAS, TRANSMISSION, SMOOTHNESS, fmtDateTime } from '../utils/format';

export default function FieldReports() {
  const { eventId, subscribe } = useApp();
  const navigate = useNavigate();
  const lgas = useLgaOptions();
  const [tab, setTab] = useState('all');
  const [f, setF] = useState({ lga: '', ward: '', status: '', q: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [fresh, setFresh] = useState(new Set());
  const wards = useWardOptions(f.lga);
  const { run, pending } = useAction();

  useEffect(() => setPage(1), [f, tab]);
  useEffect(() => subscribe('report:new', (r) => setFresh((s) => new Set(s).add(r._id))), [subscribe]);

  const params = {
    event: eventId, lga: f.lga, ward: f.ward, q: f.q,
    status: tab === 'all' ? f.status : undefined,
    verified: tab === 'verified' ? 'true' : tab === 'unverified' ? 'false' : undefined,
    from: f.from ? new Date(f.from).toISOString() : undefined,
    to: f.to ? new Date(f.to).toISOString() : undefined,
    page, limit: 25,
  };
  const { data, error, loading, reload } = useApi('/reports', params, { refreshOn: ['report:new', 'report:updated'], enabled: !!eventId });

  return (
    <div>
      <PageHeader
        eyebrow="Field"
        title="Field Reports"
        subtitle="Structured polling-unit reports submitted by authorised observers. Verified and unverified reports are shown separately."
        actions={<Button variant="secondary" icon={Download} loading={pending} onClick={() => run(() => api.download('/reports/export.csv', { event: eventId, status: f.status }, 'reports.csv'))}>Export CSV</Button>}
      />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All reports' }, { value: 'verified', label: 'Verified only' }, { value: 'unverified', label: 'Unverified (pending review)' }]} />
      <Card bodyClass="p-0">
        <div className="grid gap-2 border-b border-line p-4 sm:grid-cols-3 xl:grid-cols-6">
          <SearchInput value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Report reference…" />
          <Select value={f.lga} onChange={(e) => setF({ ...f, lga: e.target.value, ward: '' })} placeholder="All LGAs" options={lgas} />
          <Select value={f.ward} onChange={(e) => setF({ ...f, ward: e.target.value })} placeholder="All wards" options={wards} disabled={!f.lga} />
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} placeholder="All statuses" disabled={tab !== 'all'} options={Object.entries(REPORT_STATUS).filter(([k]) => k !== 'draft').map(([k, v]) => ({ value: k, label: v.label }))} />
          <Input type="datetime-local" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} title="Submitted from" />
          <Input type="datetime-local" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} title="Submitted to" />
        </div>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            loading={loading}
            rows={data?.items}
            onRowClick={(r) => navigate(`/reports/${r._id}`)}
            rowClass={(r) => (fresh.has(r._id) ? 'flash-in' : '')}
            columns={[
              { label: 'Reference', render: (r) => <span className="flex items-center gap-1.5"><Mono className="text-ink">{r.reference}</Mono>{r.isDemo && <DemoTag />}</span> },
              { label: 'Polling unit', render: (r) => <span><Mono>{r.pollingUnit?.code}</Mono></span> },
              { label: 'LGA', render: (r) => r.lga?.name },
              { label: 'Observer', render: (r) => <Mono>{r.observer?.agentRef}</Mono> },
              { label: 'BVAS', render: (r) => <span className="text-xs">{BVAS[r.bvasPerformance] || '—'}</span> },
              { label: 'Transmission', render: (r) => <span className={r.transmission === 'failed' ? 'text-xs font-semibold text-red-700' : 'text-xs'}>{TRANSMISSION[r.transmission] || '—'}</span> },
              { label: 'Voting', render: (r) => <span className="text-xs">{SMOOTHNESS[r.votingSmoothness] || '—'}</span> },
              { label: 'Voters', align: 'right', render: (r) => r.votersPresent ?? '—' },
              { label: 'Submitted', render: (r) => fmtDateTime(r.submittedAt) },
              { label: 'Amended', align: 'right', render: (r) => (r.amendments?.length ? <span className="font-semibold text-gold-700">{r.amendments.length}</span> : '—') },
              { label: 'Verification', render: (r) => <StatusBadge map={REPORT_STATUS} value={r.status} /> },
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>
    </div>
  );
}
