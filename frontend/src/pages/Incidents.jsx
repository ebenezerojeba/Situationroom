import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Download, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useAction } from '../hooks/useApi';
import { useLgaOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Card, PageHeader, ErrorState, Table, Pagination, Button, Select, Mono, SearchInput, DemoTag, StatusBadge, Kpi, Checkbox } from '../components/ui';
import IncidentForm from '../components/IncidentForm';
import { INCIDENT_STATUS, PRIORITY, INCIDENT_CATEGORY, CONFIRMATION, fmtDateTime, fmtNum } from '../utils/format';

export default function Incidents() {
  const { eventId } = useApp();
  const { can, user } = useAuth();
  const navigate = useNavigate();
  const lgas = useLgaOptions();
  const [f, setF] = useState({ lga: '', status: '', priority: '', category: '', q: '', assignedToMe: false });
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { run, pending } = useAction();
  useEffect(() => setPage(1), [f]);

  const { data, error, loading, reload } = useApi(
    '/incidents',
    { event: eventId, ...f, assignedToMe: f.assignedToMe ? 'true' : undefined, page, limit: 25 },
    { refreshOn: ['incident:new', 'incident:updated'], enabled: !!eventId }
  );
  const overview = useApi('/analytics', { event: eventId }, { refreshOn: ['incident:new', 'incident:updated'], enabled: !!eventId && can('analytics:view') });
  const st = overview.data?.incidents?.byStatus || {};

  return (
    <div>
      <PageHeader
        eyebrow="Field"
        title="Incident Management"
        subtitle="Administrative incidents documented at polling units, from submission through review, assignment and resolution."
        actions={
          <>
            {can('reports:view') && <Button variant="secondary" icon={Download} loading={pending} onClick={() => run(() => api.download('/incidents/export.csv', { event: eventId }, 'incidents.csv'))}>Export CSV</Button>}
            {can('incidents:create') && <Button icon={Plus} onClick={() => setCreating(true)}>Document incident</Button>}
          </>
        }
      />
      {overview.data && (
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi label="Open" value={fmtNum(st.open || 0)} tone="red" icon={AlertTriangle} />
          <Kpi label="Under review" value={fmtNum(st.under_review || 0)} tone="gold" />
          <Kpi label="Assigned" value={fmtNum(st.assigned || 0)} tone="blue" />
          <Kpi label="Resolved" value={fmtNum(st.resolved || 0)} />
          <Kpi label="Closed" value={fmtNum(st.closed || 0)} tone="slate" />
          <Kpi label="Avg. resolution" value={overview.data.incidents.avgResolutionMinutes != null ? `${overview.data.incidents.avgResolutionMinutes}m` : '—'} tone="slate" />
        </div>
      )}
      <Card bodyClass="p-0">
        <div className="grid gap-2 border-b border-line p-4 sm:grid-cols-3 xl:grid-cols-6">
          <SearchInput value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Reference or title…" />
          <Select value={f.lga} onChange={(e) => setF({ ...f, lga: e.target.value })} placeholder="All LGAs" options={lgas} />
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} placeholder="All statuses" options={[{ value: 'open_all', label: 'All unresolved' }, ...Object.entries(INCIDENT_STATUS).map(([k, v]) => ({ value: k, label: v.label }))]} />
          <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} placeholder="All priorities" options={Object.entries(PRIORITY).map(([k, v]) => ({ value: k, label: v.label }))} />
          <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="All categories" options={Object.entries(INCIDENT_CATEGORY).map(([k, v]) => ({ value: k, label: v }))} />
          {['lga_coordinator', 'ward_coordinator', 'state_admin'].includes(user.role) && (
            <Checkbox checked={f.assignedToMe} onChange={(v) => setF({ ...f, assignedToMe: v })} label="Assigned to me" />
          )}
        </div>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            loading={loading}
            rows={data?.items}
            onRowClick={(i) => navigate(`/incidents/${i._id}`)}
            columns={[
              { label: 'Reference', render: (i) => <span className="flex items-center gap-1.5"><Mono className="text-ink">{i.reference}</Mono>{i.isDemo && <DemoTag />}</span> },
              { label: 'Incident', render: (i) => <span className="block max-w-[260px] truncate font-medium text-ink">{i.title}</span> },
              { label: 'Category', render: (i) => <span className="text-xs">{INCIDENT_CATEGORY[i.category]}</span> },
              { label: 'Polling unit', render: (i) => <Mono>{i.pollingUnit?.code}</Mono> },
              { label: 'LGA', render: (i) => i.lga?.name },
              { label: 'Priority', render: (i) => <StatusBadge map={PRIORITY} value={i.priority} /> },
              { label: 'Status', render: (i) => <StatusBadge map={INCIDENT_STATUS} value={i.status} /> },
              { label: 'Confirmation', render: (i) => <span className="text-xs text-muted">{CONFIRMATION[i.confirmation]?.label}</span> },
              { label: 'Supervisor', render: (i) => i.assignedSupervisor?.name || <span className="text-xs text-muted">Unassigned</span> },
              { label: 'Reported', render: (i) => fmtDateTime(i.createdAt) },
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>
      <IncidentForm open={creating} onClose={() => setCreating(false)} onSaved={(inc) => inc && navigate(`/incidents/${inc._id}`)} />
    </div>
  );
}
