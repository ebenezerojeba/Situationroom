import { useEffect, useState } from 'react';
import { useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { Modal, Button, Field, Textarea, Notice } from './ui';
import ReportFields, { SHEET_KEYS, sheetPayload } from './ReportFields';

/** Records a correction to a submitted report. The original submission is preserved. */
export default function AmendModal({ report, onClose, onSaved }) {
  const [values, setValues] = useState({});
  const [reason, setReason] = useState('');
  const { run, pending } = useAction();

  useEffect(() => {
    if (report) {
      setValues(Object.fromEntries(SHEET_KEYS.map((k) => [k, report[k] ?? (k === 'arrivalTime' ? null : '')])));
      setReason('');
    }
  }, [report]);

  const save = async () => {
    const changed = {};
    for (const [k, v] of Object.entries(sheetPayload(values))) {
      const cur = report[k] ?? '';
      const norm = (x) => (k === 'arrivalTime' && x ? new Date(x).toISOString() : x ?? '');
      if (String(norm(v) ?? '') !== String(norm(cur) ?? '')) changed[k] = k === 'arrivalTime' && v ? new Date(v).toISOString() : v;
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
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Transmission status confirmed with the presiding officer" />
      </Field>
    </Modal>
  );
}
