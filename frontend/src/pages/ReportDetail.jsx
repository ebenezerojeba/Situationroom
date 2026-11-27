import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck, PencilLine } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Card, PageHeader, ErrorState, Spinner, KeyValue, StatusBadge, Mono, DemoTag, Button, Notice } from '../components/ui';
import { OriginalVsCurrent, AmendmentTrail, VerificationTrail } from '../components/ReportContent';
import AmendModal from '../components/AmendModal';
import { REPORT_STATUS, fmtDateTime } from '../utils/format';

export default function ReportDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const [amending, setAmending] = useState(false);
  const { data: r, error, reload } = useApi(`/reports/${id}`, {}, { refreshOn: ['report:updated'] });
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!r) return <Spinner />;

  return (
    <div>
      <Link to="/reports" className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Field reports
      </Link>
      <PageHeader
        eyebrow="Field report"
        title={<span className="flex items-center gap-2"><span className="font-mono">{r.reference}</span>{r.isDemo && <DemoTag />}</span>}
        subtitle={`${r.pollingUnit?.name} (${r.pollingUnit?.code}) · ${r.ward?.name} · ${r.lga?.name} LGA`}
        actions={
          <>
            <StatusBadge map={REPORT_STATUS} value={r.status} />
            {can('reports:verify') && ['submitted', 'awaiting_review', 'under_verification'].includes(r.status) && (
              <Link to={`/verification?report=${r._id}`}><Button icon={ShieldCheck}>Open in Verification Centre</Button></Link>
            )}
            {can('reports:amend') && r.isFinal && <Button variant="secondary" icon={PencilLine} onClick={() => setAmending(true)}>Record amendment</Button>}
          </>
        }
      />
      {r.status !== 'verified' && (
        <Notice className="mb-5" title="Unverified information">
          This report has not been verified. Treat its content as an unconfirmed field observation until a verification officer approves it.
        </Notice>
      )}
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Card title="Report record" icon={FileText}>
            <KeyValue
              cols={3}
              items={[
                ['Report reference', <Mono key="r">{r.reference}</Mono>],
                ['Election event', r.electionEvent?.name],
                ['Polling-unit reference', <Mono key="p">{r.pollingUnit?.code}</Mono>],
                ['Observer reference', <Mono key="o">{r.observer?.agentRef}</Mono>],
                ['Observer', r.observer?.fullName],
                ['Submission time', fmtDateTime(r.submittedAt)],
                ['Verification status', <StatusBadge key="s" map={REPORT_STATUS} value={r.status} />],
                ['Reviewer', r.verification?.reviewer?.name],
                ['Decision time', fmtDateTime(r.verification?.decidedAt)],
              ]}
            />
          </Card>
          <Card title="Submitted content" subtitle="Original submission compared with current values">
            <OriginalVsCurrent report={r} />
          </Card>
        </div>
        <div className="space-y-5">
          <VerificationTrail records={r.verificationRecords} />
          <AmendmentTrail amendments={r.amendments} />
        </div>
      </div>
      <AmendModal report={amending ? r : null} onClose={() => setAmending(false)} onSaved={reload} />
    </div>
  );
}
