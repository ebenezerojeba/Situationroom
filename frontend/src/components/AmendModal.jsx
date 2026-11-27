import { useEffect, useState } from 'react';
import { useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { Modal, Button, Field, Textarea, Notice } from './ui';
import ReportFields from './ReportFields';

/** Records a correction to a submitted report. The original submission is preserved. */
export default function AmendModal({ report, onClose, onSaved }) {
  const [values, setValues] = useState({});
  const [reason, setReason] = useState('');
  const { run, pending } = useAction();

  useEffect(() => {
    if (report) {
      setValues({
        arrivalTime: report.arrivalTime, accreditationStatus: report.accreditationStatus || '', votingStatus: report.votingStatus || '',
        materialsStatus: report.materialsStatus || '', materialsNotes: report.materialsNotes || '', observations: report.observations || '', comments: report.comments || '',
      });
      setReason('');
    }
  }, [report]);

  const save = async () => {
    const changed = {};
    for (const [k, v] of Object.entries(values)) {
      const cur = report[k] ?? '';
      const norm = (x) => (k === 'arrivalTime' && x ? new Date(x).toISOString() : x ?? '');
      if (norm(v) !== norm(cur)) changed[k] = k === 'arrivalTime' && v ? new Date(v).toISOString() : v;
    }
    await run(() => api.post(`/reports/${report._id}/amendments`, { reason, ...changed }), { success: 'Amendment recorded — report returned to review' });
    onSaved?.();
    onClose();
  };

  return (
    <Modal
      open={!!report}
      onClose={onClose}
      size="lg"
      title={`Record amendment — ${report?.reference}`}
      subtitle="The original submission is preserved. This correction is logged with your identity and reason."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={pending} disabled={reason.trim().length < 5}>Record amendment</Button>
        </>
      }
    >
      <Notice className="mb-4">Recording an amendment returns the report to the verification queue for re-review.</Notice>
      <ReportFields values={values} onChange={setValues} />
      <Field label="Reason for amendment" required className="mt-4" hint="Minimum 5 characters">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Materials count corrected after recount" />
      </Field>
    </Modal>
  );
}
