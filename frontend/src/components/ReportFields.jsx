import { Field, Input, Textarea, cx } from './ui';
import { YES_NO, BVAS, TRANSMISSION, SMOOTHNESS, toLocalInput } from '../utils/format';

/** Report content keys, in the order of the Polling Units Monitor's Report Sheet. */
export const SHEET_KEYS = [
  'arrivalTime', 'inecOfficialsCount', 'apcAgentPresent',
  'bvasPerformance', 'accreditationChallenges', 'transmission',
  'votingSmoothness', 'votersPresent', 'observations',
];

export const EMPTY_SHEET = {
  arrivalTime: null, inecOfficialsCount: '', apcAgentPresent: '', bvasPerformance: '', accreditationChallenges: '',
  transmission: '', votingSmoothness: '', votersPresent: '', observations: '',
};

/** Converts form values to an API payload: blank numbers become null (never 0). */
export function sheetPayload(v) {
  const out = {};
  for (const k of SHEET_KEYS) {
    const val = v[k];
    if (k === 'inecOfficialsCount' || k === 'votersPresent') out[k] = val === '' || val == null ? null : Number(val);
    else out[k] = val === '' ? null : val ?? null;
  }
  return out;
}

/** Fields required before final submission (labels shown to the observer). */
export function missingSheetFields(v) {
  const m = [];
  if (!v.arrivalTime) m.push('arrival of INEC officials');
  if (v.inecOfficialsCount === '' || v.inecOfficialsCount == null) m.push('number of INEC officials');
  if (!v.apcAgentPresent) m.push('APC party agent present');
  if (!v.bvasPerformance) m.push('BVAS performance');
  if (!v.transmission) m.push('transmission');
  if (!v.votingSmoothness) m.push('how smooth');
  if (v.votersPresent === '' || v.votersPresent == null) m.push('voters present');
  return m;
}

function Choice({ value, onChange, options, cols = 2 }) {
  return (
    <div className={cx('grid gap-2', cols === 3 ? 'grid-cols-3' : cols === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2')}>
      {Object.entries(options).map(([k, label]) => (
        <button
          type="button"
          key={k}
          onClick={() => onChange(k)}
          aria-pressed={value === k}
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

const Section = ({ title, children }) => (
  <section className="space-y-4">
    <h3 className="border-b border-line pb-1.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-brand-700">{title}</h3>
    {children}
  </section>
);

const num = (v) => (v === '' || v == null ? '' : v);
const toNum = (v) => (v === '' ? '' : Math.max(0, parseInt(v, 10) || 0));

/** The Polling Units Monitor's Report Sheet, used for drafting, submitting and amending. */
export default function ReportFields({ values, onChange, disabled }) {
  const set = (k, v) => onChange({ ...values, [k]: v });
  return (
    <fieldset disabled={disabled} className="grid gap-7">
      <Section title="Arrival">
        <Field label="Time of arrival of INEC officials" required>
          <Input
            type="datetime-local"
            value={toLocalInput(values.arrivalTime)}
            max={toLocalInput(new Date())}
            onChange={(e) => set('arrivalTime', e.target.value ? new Date(e.target.value).toISOString() : null)}
            className="h-11"
          />
        </Field>
        <Field label="How many INEC officials" required>
          <Input type="number" inputMode="numeric" min={0} max={100} value={num(values.inecOfficialsCount)} onChange={(e) => set('inecOfficialsCount', toNum(e.target.value))} className="h-11" />
        </Field>
        <Field label="Is APC party agent present" required group>
          <Choice value={values.apcAgentPresent} onChange={(v) => set('apcAgentPresent', v)} options={YES_NO} />
        </Field>
      </Section>

      <Section title="Accreditation">
        <Field label="I. BVAS performance" required group>
          <Choice value={values.bvasPerformance} onChange={(v) => set('bvasPerformance', v)} options={BVAS} cols={4} />
        </Field>
        <Field label="II. Challenges (if any)" hint="Describe any accreditation challenges observed.">
          <Textarea value={values.accreditationChallenges || ''} onChange={(e) => set('accreditationChallenges', e.target.value)} maxLength={2000} />
        </Field>
        <Field label="III. Transmission" required group>
          <Choice value={values.transmission} onChange={(v) => set('transmission', v)} options={TRANSMISSION} cols={4} />
        </Field>
      </Section>

      <Section title="Voting">
        <Field label="How smooth" required group>
          <Choice value={values.votingSmoothness} onChange={(v) => set('votingSmoothness', v)} options={SMOOTHNESS} cols={4} />
        </Field>
        <Field label="How many voters present" required>
          <Input type="number" inputMode="numeric" min={0} value={num(values.votersPresent)} onChange={(e) => set('votersPresent', toNum(e.target.value))} className="h-11" />
        </Field>
        <Field label="Any observations or suggestions" hint="Factual observations only.">
          <Textarea rows={4} value={values.observations || ''} onChange={(e) => set('observations', e.target.value)} maxLength={5000} />
        </Field>
      </Section>
    </fieldset>
  );
}
