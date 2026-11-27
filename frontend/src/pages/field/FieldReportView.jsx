import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, PencilLine } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { Card, Spinner, ErrorState, StatusBadge, Mono, Button, KeyValue, Notice } from '../../components/ui';
import { OriginalVsCurrent, AmendmentTrail } from '../../components/ReportContent';
import AmendModal from '../../components/AmendModal';
import { REPORT_STATUS, fmtDateTime } from '../../utils/format';

export default function FieldReportView() {
  const { id } = useParams();
  const [amending, setAmending] = useState(false);
  const { data: r, error, reload } = useApi(`/reports/${id}`);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!r) return <Spinner />;
  return (
    <div className="space-y-4">
      <Link to="/field" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to my assignment
      </Link>
      <Card
        title={<span className="font-mono normal-case">{r.reference}</span>}
        actions={<StatusBadge map={REPORT_STATUS} value={r.status} />}
      >
        <KeyValue
          items={[
            ['Polling unit', <Mono key="p">{r.pollingUnit?.code}</Mono>],
            ['Election event', r.electionEvent?.name],
            ['Submitted', fmtDateTime(r.submittedAt)],
            ['Verification', r.verification?.decidedAt ? `${REPORT_STATUS[r.status].label} ${fmtDateTime(r.verification.decidedAt)}` : 'Pending'],
          ]}
        />
        {r.verification?.notes && r.verification?.decidedAt && (
          <Notice tone={r.status === 'verified' ? 'green' : 'red'} className="mt-3" title="Reviewer note">{r.verification.notes}</Notice>
        )}
      </Card>
      {r.status === 'draft' ? (
        <Notice tone="slate">This is a draft. Return to your assignment page to complete and submit it.</Notice>
      ) : (
        <>
          <Card title="Submitted content">
            <div className="overflow-x-auto">
              <OriginalVsCurrent report={r} />
            </div>
          </Card>
          <Button variant="secondary" size="lg" className="w-full" icon={PencilLine} onClick={() => setAmending(true)}>Record an amendment</Button>
          <AmendmentTrail amendments={r.amendments} />
        </>
      )}
      <AmendModal report={amending ? r : null} onClose={() => setAmending(false)} onSaved={reload} />
    </div>
  );
}
