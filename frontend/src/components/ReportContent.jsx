import { History, ShieldCheck, Lock } from 'lucide-react';
import { Card, Badge } from './ui';
import { FIELD_LABELS, displayField, fmtDateTime, REPORT_STATUS } from '../utils/format';

const LEGACY_KEYS = ['accreditationStatus', 'votingStatus', 'materialsStatus', 'materialsNotes', 'comments'];
const SHEET_KEYS = ['arrivalTime', 'inecOfficialsCount', 'apcAgentPresent', 'bvasPerformance', 'accreditationChallenges', 'transmission', 'votingSmoothness', 'votersPresent', 'observations'];

/** Side-by-side original submission vs current values; amended fields highlighted. */
export function OriginalVsCurrent({ report }) {
  const original = report.original || {};
  // Sheet fields always; earlier-format fields only when the report contains them.
  const KEYS = [...SHEET_KEYS, ...LEGACY_KEYS.filter((k) => report[k] != null && report[k] !== '' || (original[k] != null && original[k] !== ''))];
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-muted">
            <th className="w-1/4 px-4 py-2">Field</th>
            <th className="px-4 py-2">
              <span className="flex items-center gap-1.5"><Lock className="h-3 w-3" /> Original submission (preserved)</span>
            </th>
            <th className="px-4 py-2">Current value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {KEYS.map((k) => {
            const o = displayField(k, original[k]);
            const c = displayField(k, report[k]);
            const changed = report.original && o !== c;
            return (
              <tr key={k} className={changed ? 'bg-gold-50/60' : ''}>
                <td className="px-4 py-2.5 align-top text-xs font-semibold text-ink-soft">{FIELD_LABELS[k]}</td>
                <td className="whitespace-pre-wrap px-4 py-2.5 align-top text-ink">{report.original ? o : <span className="text-muted">Not yet submitted</span>}</td>
                <td className="whitespace-pre-wrap px-4 py-2.5 align-top text-ink">
                  {c} {changed && <Badge tone="gold" className="ml-1">Amended</Badge>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function AmendmentTrail({ amendments }) {
  return (
    <Card title="Amendment history" icon={History} subtitle="Corrections are recorded; the original is never overwritten">
      {!amendments?.length ? (
        <div className="text-sm text-muted">No amendments recorded.</div>
      ) : (
        <ol className="space-y-4">
          {amendments.map((a, i) => (
            <li key={a._id || i} className="border-l-2 border-gold-400 pl-3">
              <div className="text-xs text-muted">
                Amendment {i + 1} · {fmtDateTime(a.at)} · {a.byName || 'Recorded user'}
              </div>
              <div className="mt-0.5 text-sm font-medium text-ink">Reason: {a.reason}</div>
              <ul className="mt-1 space-y-0.5 text-xs text-ink-soft">
                {a.changes.map((c) => (
                  <li key={c.field}>
                    <span className="font-semibold">{FIELD_LABELS[c.field] || c.field}:</span> {displayField(c.field, c.from)} → {displayField(c.field, c.to)}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

const ACTION_LABEL = { start_review: 'Verification started', note: 'Verification note', verify: 'Verified', reject: 'Rejected' };

export function VerificationTrail({ records }) {
  return (
    <Card title="Verification trail" icon={ShieldCheck} subtitle="Reviewer identity and timestamps">
      {!records?.length ? (
        <div className="text-sm text-muted">No verification activity yet.</div>
      ) : (
        <ol className="space-y-3">
          {records.map((r) => (
            <li key={r._id} className="border-l-2 border-brand-300 pl-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-ink">{ACTION_LABEL[r.action]}</span>
                {r.toStatus && r.fromStatus !== r.toStatus && <Badge tone={REPORT_STATUS[r.toStatus]?.tone}>{REPORT_STATUS[r.toStatus]?.label}</Badge>}
                <span className="text-muted">{fmtDateTime(r.createdAt)}</span>
              </div>
              <div className="text-xs text-muted">{r.reviewer?.name || r.reviewerName}</div>
              {r.notes && <div className="mt-0.5 text-sm text-ink">{r.notes}</div>}
              {r.checks && Object.keys(r.checks).length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {Object.entries(r.checks).map(([k, v]) => (
                    <Badge key={k} tone={v ? 'green' : 'slate'}>{v ? '✓' : '—'} {k.replace(/([A-Z])/g, ' $1').toLowerCase()}</Badge>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

