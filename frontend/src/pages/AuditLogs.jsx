import { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { Card, PageHeader, ErrorState, Table, Pagination, Select, SearchInput, Input, Mono, Badge, Modal } from '../components/ui';
import { fmtDateTime, actionLabel } from '../utils/format';

const TONE = (a) => (a.includes('fail') || a.includes('reject') || a.includes('deactivat') ? 'red' : a.startsWith('verification') ? 'green' : a.startsWith('incident') ? 'orange' : a.startsWith('export') || a.startsWith('membership') ? 'violet' : 'slate');

export default function AuditLogs() {
  const [f, setF] = useState({ entityType: '', action: '', q: '', from: '', to: '' });
  const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setDq(f.q), 300);
    return () => clearTimeout(t);
  }, [f.q]);
  useEffect(() => setPage(1), [f.entityType, f.action, dq, f.from, f.to]);

  const { data, error, loading, reload } = useApi('/audit-logs', {
    entityType: f.entityType, action: f.action, q: dq, page, limit: 50,
    from: f.from ? new Date(f.from).toISOString() : undefined, to: f.to ? new Date(f.to).toISOString() : undefined,
  });

  return (
    <div>
      <PageHeader eyebrow="Administration" title="Audit Logs" subtitle="Immutable record of sign-ins, submissions, verification decisions, incident changes, exports and administrative actions." />
      <Card bodyClass="p-0" title="Audit trail" icon={ScrollText}>
        <div className="grid gap-2 border-b border-line p-4 sm:grid-cols-2 xl:grid-cols-5">
          <SearchInput value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Actor or record reference…" />
          <Select value={f.entityType} onChange={(e) => setF({ ...f, entityType: e.target.value })} placeholder="All record types" options={(data?.entityTypes || []).map((t) => ({ value: t, label: t }))} />
          <Select
            value={f.action}
            onChange={(e) => setF({ ...f, action: e.target.value })}
            placeholder="All actions"
            options={['auth', 'report', 'verification', 'incident', 'agent', 'user', 'export', 'import', 'sitrep', 'settings', 'event', 'membership', 'system'].map((a) => ({ value: a, label: a.charAt(0).toUpperCase() + a.slice(1) }))}
          />
          <Input type="datetime-local" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} title="From" />
          <Input type="datetime-local" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} title="To" />
        </div>
        {error ? (
          <div className="p-4"><ErrorState error={error} onRetry={reload} /></div>
        ) : (
          <Table
            dense
            loading={loading}
            rows={data?.items}
            onRowClick={setOpen}
            columns={[
              { label: 'Time', render: (a) => <span className="text-xs">{fmtDateTime(a.createdAt)}</span> },
              { label: 'Action', render: (a) => <Badge tone={TONE(a.action)}>{actionLabel(a.action)}</Badge> },
              { label: 'Actor', render: (a) => <span className="text-ink">{a.actorName || 'System'}</span> },
              { label: 'Role', render: (a) => <span className="text-xs text-muted">{a.actorRole?.replace('_', ' ')}</span> },
              { label: 'Record', render: (a) => <span className="text-xs">{a.entityType}</span> },
              { label: 'Reference', render: (a) => <Mono>{a.entityRef || '—'}</Mono> },
              { label: 'IP', render: (a) => <span className="font-mono text-[11px] text-muted">{a.ip || '—'}</span> },
            ]}
          />
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onChange={setPage} />}
      </Card>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? actionLabel(open.action) : ''} subtitle={open ? fmtDateTime(open.createdAt) : ''}>
        {open && <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-ink-soft">{JSON.stringify(open, null, 2)}</pre>}
      </Modal>
    </div>
  );
}
