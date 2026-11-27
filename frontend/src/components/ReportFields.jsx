import { Field, Input, Textarea, cx } from './ui';
import { COMMENCEMENT, MATERIALS, toLocalInput } from '../utils/format';

function Choice({ value, onChange, options }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {Object.entries(options).map(([k, label]) => (
        <button
          type="button"
          key={k}
          onClick={() => onChange(k)}
          className={cx(
            'min-h-11 rounded-lg border px-3 py-2 text-left text-sm font-medium transition',
            value === k ? 'border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-500/20' : 'border-line bg-white text-ink-soft hover:border-brand-200'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** The structured field-report content fields, used for drafting, submitting and amending. */
export default function ReportFields({ values, onChange, disabled }) {
  const set = (k, v) => onChange({ ...values, [k]: v });
  return (
    <fieldset disabled={disabled} className="grid gap-5">
      <Field label="Arrival time at polling unit" required>
        <Input
          type="datetime-local"
          value={toLocalInput(values.arrivalTime)}
          max={toLocalInput(new Date())}
          onChange={(e) => set('arrivalTime', e.target.value ? new Date(e.target.value).toISOString() : null)}
          className="h-11"
        />
      </Field>
      <Field label="Accreditation commencement status" required group>
        <Choice value={values.accreditationStatus} onChange={(v) => set('accreditationStatus', v)} options={COMMENCEMENT} />
      </Field>
      <Field label="Voting commencement status" required group>
        <Choice value={values.votingStatus} onChange={(v) => set('votingStatus', v)} options={COMMENCEMENT} />
      </Field>
      <Field label="Availability of election materials" required group>
        <Choice value={values.materialsStatus} onChange={(v) => set('materialsStatus', v)} options={MATERIALS} />
      </Field>
      {['partial', 'not_available'].includes(values.materialsStatus) && (
        <Field label="Materials notes" hint="Describe which materials were not observed. Record facts observed only.">
          <Textarea value={values.materialsNotes || ''} onChange={(e) => set('materialsNotes', e.target.value)} maxLength={2000} />
        </Field>
      )}
      <Field label="General administrative observations" hint="Factual observations only.">
        <Textarea rows={4} value={values.observations || ''} onChange={(e) => set('observations', e.target.value)} maxLength={5000} />
      </Field>
      <Field label="Additional comments">
        <Textarea value={values.comments || ''} onChange={(e) => set('comments', e.target.value)} maxLength={5000} />
      </Field>
    </fieldset>
  );
}
