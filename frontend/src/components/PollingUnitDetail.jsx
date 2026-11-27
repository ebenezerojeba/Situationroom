import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../hooks/useApi';
import { Modal, Spinner, ErrorState, KeyValue, StatusBadge, Badge, Mono, DemoTag, Table, EmptyState } from './ui';
import { PU_STATUS, REPORT_STATUS, INCIDENT_STATUS, PRIORITY, fmtDateTime, BVAS, TRANSMISSION, CONFIRMATION } from '../utils/format';

export function PuStatusBadge({ status }) {
  const s = PU_STATUS[status] || PU_STATUS.no_report;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ring-line" style={{ color: s.color }}>
      <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
      {s.short}
    </span>
  );
}

export default function PollingUnitDetail({ id, onClose }) {
  const { eventId } = useApp();
  const { data, error, loading, reload } = useApi(id ? `/polling-units/${id}` : null, { event: eventId }, { refreshOn: ['pu:status'], enabled: !!id });
  return (
    <Modal open={!!id} onClose={onClose} size="lg" title={data ? data.name : 'Polling unit'} subtitle={data ? `${data.code} · ${data.ward?.name} · ${data.lga?.name} LGA` : ''}>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading || !data ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <PuStatusBadge status={data.reporting.status} />
            {data.isDemo && <DemoTag />}
            {data.location?.verified ? (
              <Badge tone="green">
                <MapPin className="h-3 w-3" /> Verified coordinates
              </Badge>
            ) : (
              <Badge tone="slate">No verified coordinates — directory only</Badge>
            )}
          </div>
          <KeyValue
            cols={3}
            items={[
              ['PU code', <Mono key="c">{data.code}</Mono>],
              ['Ward', data.ward?.name],
              ['LGA', data.lga?.name],
              ['Reports received', data.reporting.reports],
              ['Verified reports', data.reporting.verifiedReports],
              ['Last report', fmtDateTime(data.reporting.lastReportAt)],
              ['Address', data.address],
              ['Assigned agents', data.agents.map((a) => `${a.fullName} (${a.agentRef})`).join(', ') || 'None assigned'],
              ['Data source', data.dataSource],
            ]}
          />
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Field reports</h4>
            <div className="overflow-hidden rounded-lg border border-line">
              <Table
                dense
                rows={data.reports}
                empty={<EmptyState title="No report received" message="No final report has been submitted for this polling unit in the selected event." />}
                columns={[
                  { label: 'Reference', render: (r) => <Link className="font-mono text-xs font-semibold text-brand-700 hover:underline" to={`/reports/${r._id}`}>{r.reference}</Link> },
                  { label: 'Observer', render: (r) => r.observer?.agentRef },
                  { label: 'Submitted', render: (r) => fmtDateTime(r.submittedAt) },
                  { label: 'BVAS', render: (r) => BVAS[r.bvasPerformance] || '—' },
                  { label: 'Transmission', render: (r) => TRANSMISSION[r.transmission] || '—' },
                  { label: 'Voters', render: (r) => r.votersPresent ?? '—' },
                  { label: 'Status', render: (r) => <StatusBadge map={REPORT_STATUS} value={r.status} /> },
                ]}
              />
            </div>
          </div>
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Incidents</h4>
            <div className="overflow-hidden rounded-lg border border-line">
              <Table
                dense
                rows={data.incidents}
                empty={<EmptyState title="No incidents documented" />}
                columns={[
                  { label: 'Reference', render: (r) => <Link className="font-mono text-xs font-semibold text-brand-700 hover:underline" to={`/incidents/${r._id}`}>{r.reference}</Link> },
                  { label: 'Title', render: (r) => <span className="block max-w-[220px] truncate">{r.title}</span> },
                  { label: 'Priority', render: (r) => <StatusBadge map={PRIORITY} value={r.priority} /> },
                  { label: 'Status', render: (r) => <StatusBadge map={INCIDENT_STATUS} value={r.status} /> },
                  { label: 'Confirmation', render: (r) => CONFIRMATION[r.confirmation]?.label },
                ]}
              />
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
