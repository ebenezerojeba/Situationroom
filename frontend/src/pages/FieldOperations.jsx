import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, UserCheck, UserX, Users, Radio, Plus, ShieldCheck, Smartphone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Card, PageHeader, ErrorState, Spinner, Kpi, Table, ProgressBar, Button, Mono, Notice, EmptyState } from '../components/ui';
import { CheckInLine } from '../components/charts';
import AgentForm from '../components/AgentForm';
import { fmtNum, fmtPct, fmtTime, timeAgo } from '../utils/format';

export default function FieldOperations() {
  const { eventId, subscribe } = useApp();
  const { can } = useAuth();
  const [registering, setRegistering] = useState(null);
  const [liveCheckins, setLiveCheckins] = useState([]);
  const overview = useApi('/analytics', { event: eventId }, { refreshOn: ['stats:changed', 'agent:checkin'], enabled: !!eventId });
  const notChecked = useApi('/agents', { event: eventId, type: 'observer', status: 'active', checkedIn: 'false', limit: 8 }, { refreshOn: ['agent:checkin'], enabled: !!eventId });
  const supervisors = useApi('/agents', { event: eventId, type: 'supervisor', limit: 8 }, { enabled: !!eventId });

  useEffect(() => subscribe('agent:checkin', (p) => setLiveCheckins((x) => [{ ...p, id: Math.random() }, ...x].slice(0, 12))), [subscribe]);

  if (overview.error) return <ErrorState error={overview.error} onRetry={overview.reload} />;
  if (!overview.data) return <Spinner />;
  const c = overview.data.checkins;
  const s = overview.data.stats;

  return (
    <div>
      <PageHeader
        eyebrow="Field"
        title="Field Operations"
        subtitle="Deployment, check-in and reporting activity of authorised field observers and operational supervisors."
        actions={
          <>
            <Link to="/agents"><Button variant="secondary" icon={Users}>All agents</Button></Link>
            {can('agents:manage') && <Button icon={Plus} onClick={() => setRegistering({})}>Register agent</Button>}
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Registered observers" value={fmtNum(c.registered)} icon={Users} sub={`${fmtNum(c.inactive)} inactive`} />
        <Kpi label="Checked in" value={fmtNum(c.checkedIn)} icon={UserCheck} sub={`${fmtPct(c.checkInPct)} of active`} to="/agents?checkedIn=true" />
        <Kpi label="Not yet checked in" value={fmtNum(c.notCheckedIn)} icon={UserX} tone="gold" to="/agents?checkedIn=false" />
        <Kpi label="PUs reporting" value={fmtNum(s.pusReporting)} icon={Radio} sub={`${fmtPct(s.coveragePct)} coverage`} />
        <Kpi label="Awaiting verification" value={fmtNum(s.reportsAwaiting)} icon={ShieldCheck} tone="gold" to="/verification" />
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card title="Deployment by LGA" icon={Activity} bodyClass="p-0">
          <Table
            dense
            rows={overview.data.byLga}
            columns={[
              { label: 'LGA', render: (r) => <span className="font-semibold text-ink">{r.name}</span> },
              { label: 'Observers', key: 'agents', align: 'right' },
              { label: 'Checked in', key: 'checkedIn', align: 'right' },
              {
                label: 'Check-in rate',
                render: (r) => {
                  const pct = r.agents ? (r.checkedIn / r.agents) * 100 : 0;
                  return (
                    <div className="flex w-28 items-center gap-2">
                      <ProgressBar value={pct} tone={pct < 60 ? 'gold' : 'brand'} />
                      <span className="w-9 text-right text-xs tabular">{pct.toFixed(0)}%</span>
                    </div>
                  );
                },
              },
              { label: 'PUs reporting', render: (r) => `${r.reporting}/${r.pollingUnits}`, align: 'right' },
              { label: 'Open inc.', key: 'openIncidents', align: 'right' },
            ]}
          />
        </Card>
        <div className="grid gap-5">
          <Card title="Check-in progression" icon={UserCheck} subtitle="Cumulative observers checked in">
            <CheckInLine timeline={c.timeline} height={190} />
          </Card>
          <Card title="Live check-ins" icon={Radio} bodyClass="p-0" subtitle="Arriving in real time">
            {!liveCheckins.length ? (
              <div className="px-5 py-6 text-center text-xs text-muted">Waiting for new check-ins… they appear here instantly.</div>
            ) : (
              <ul className="divide-y divide-line/60">
                {liveCheckins.map((x) => (
                  <li key={x.id} className="flash-in flex items-center justify-between px-5 py-2 text-xs">
                    <span><Mono>{x.agentRef}</Mono> · {x.lga}</span>
                    <span className="text-muted">{fmtTime(x.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Observers not yet checked in" icon={UserX} bodyClass="p-0" actions={<Link to="/agents?checkedIn=false" className="text-xs font-semibold text-brand-700 hover:underline">View all →</Link>}>
          {!notChecked.data ? <Spinner /> : !notChecked.data.items.length ? <EmptyState title="All active observers have checked in" /> : (
            <Table dense rows={notChecked.data.items} columns={[
              { label: 'Agent', render: (a) => <Mono>{a.agentRef}</Mono> },
              { label: 'Name', key: 'fullName' },
              { label: 'Polling unit', render: (a) => a.pollingUnit?.code },
              { label: 'Last activity', render: (a) => timeAgo(a.lastActivityAt) },
            ]} />
          )}
        </Card>
        <Card title="Operational supervisors" icon={ShieldCheck} bodyClass="p-0" actions={<Link to="/agents" className="text-xs font-semibold text-brand-700 hover:underline">Manage →</Link>}>
          {!supervisors.data ? <Spinner /> : (
            <Table dense rows={supervisors.data.items} columns={[
              { label: 'Agent', render: (a) => <Mono>{a.agentRef}</Mono> },
              { label: 'Name', key: 'fullName' },
              { label: 'LGA', render: (a) => a.lga?.name },
              { label: 'Ward', render: (a) => <span className="block max-w-[180px] truncate">{a.ward?.name}</span> },
            ]} />
          )}
        </Card>
      </div>

      <Notice tone="green" icon={Smartphone} className="mt-5" title="Mobile field reporting">
        Field observers sign in on their phones and are taken directly to the mobile reporting portal, where they check in, save drafts and submit reports for their assigned polling unit only.
      </Notice>
      <AgentForm agent={registering} onClose={() => setRegistering(null)} onSaved={() => overview.reload()} />
    </div>
  );
}
