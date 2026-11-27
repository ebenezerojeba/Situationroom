import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Loader2, ChevronLeft, ChevronRight, Inbox, AlertTriangle, Search } from 'lucide-react';

export const cx = (...c) => c.filter(Boolean).join(' ');

/* ------------------------------ Layout ------------------------------ */

export function PageHeader({ title, subtitle, eyebrow, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-600">{eyebrow}</div>}
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, actions, children, className, bodyClass, icon: Icon, footer }) {
  return (
    <section className={cx('rounded-xl border border-line bg-white shadow-card', className)}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 border-b border-line/70 px-5 py-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />}
            <div className="min-w-0">
              <h2 className="text-[13px] font-bold uppercase tracking-wide text-ink">{title}</h2>
              {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-5', bodyClass)}>{children}</div>
      {footer && <div className="border-t border-line/70 px-5 py-3">{footer}</div>}
    </section>
  );
}

export function Kpi({ label, value, sub, icon: Icon, tone = 'brand', to, loading }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    gold: 'bg-gold-50 text-gold-700',
    red: 'bg-red-50 text-red-700',
    slate: 'bg-slate-100 text-slate-600',
    blue: 'bg-sky-50 text-sky-700',
  };
  const bars = { brand: 'bg-brand-600', gold: 'bg-gold-500', red: 'bg-red-600', slate: 'bg-slate-400', blue: 'bg-sky-600' };
  const inner = (
    <div className="group relative h-full overflow-hidden rounded-xl border border-line bg-white px-4 py-3.5 shadow-card transition hover:border-brand-200">
      <span className={cx('absolute inset-y-0 left-0 w-1', bars[tone])} />
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] font-semibold uppercase leading-tight tracking-wide text-muted">{label}</div>
        {Icon && (
          <span className={cx('rounded-md p-1.5', tones[tone])}>
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-2 text-[26px] font-extrabold leading-none tracking-tight text-ink tabular">
        {loading ? <span className="inline-block h-6 w-16 animate-pulse rounded bg-slate-100" /> : value}
      </div>
      {sub && <div className="mt-1.5 truncate text-xs text-muted">{sub}</div>}
    </div>
  );
  return to ? <Link to={to} className="block h-full">{inner}</Link> : inner;
}

/* ------------------------------ Badges ------------------------------ */

const TONES = {
  green: 'bg-brand-50 text-brand-700 ring-brand-200',
  gold: 'bg-gold-50 text-gold-700 ring-gold-300/60',
  red: 'bg-red-50 text-red-700 ring-red-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export function Badge({ tone = 'slate', children, dot, className }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function StatusBadge({ map, value }) {
  const s = map[value] || { label: value, tone: 'slate' };
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

export function DemoTag() {
  return <span className="rounded bg-gold-100 px-1 py-px text-[9px] font-bold uppercase tracking-wider text-gold-700" title="Demonstration record">Demo</span>;
}

export function Mono({ children, className }) {
  return <span className={cx('font-mono text-[12px] font-medium text-ink-soft', className)}>{children}</span>;
}

/* ------------------------------ Controls ------------------------------ */

export function Button({ variant = 'primary', size = 'md', icon: Icon, loading, children, className, ...props }) {
  const variants = {
    primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm disabled:bg-brand-300',
    gold: 'bg-gold-500 text-brand-950 hover:bg-gold-400 shadow-sm',
    secondary: 'bg-white text-ink ring-1 ring-inset ring-line hover:bg-slate-50 disabled:text-slate-400',
    ghost: 'text-ink-soft hover:bg-slate-100',
    danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm disabled:bg-red-300',
  };
  const sizes = { sm: 'h-8 px-2.5 text-xs gap-1.5', md: 'h-9 px-3.5 text-sm gap-2', lg: 'h-11 px-5 text-[15px] gap-2' };
  return (
    <button
      className={cx('inline-flex items-center justify-center rounded-lg font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed', variants[variant], sizes[size], className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

let fieldSeq = 0;
/**
 * Form field wrapper. Use `group` when the field contains several controls (e.g. option buttons):
 * it renders a labelled group instead of a <label>, which would otherwise rename every control inside.
 */
export function Field({ label, hint, error, required, children, className, group }) {
  const [id] = useState(() => `fld-${++fieldSeq}`);
  const heading = label && (
    <span id={`${id}-label`} className="mb-1.5 block text-xs font-semibold text-ink-soft">
      {label} {required && <span className="text-red-600">*</span>}
    </span>
  );
  const foot = (
    <>
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </>
  );
  if (group) {
    return (
      <div role="group" aria-labelledby={label ? `${id}-label` : undefined} className={cx('block', className)}>
        {heading}
        {children}
        {foot}
      </div>
    );
  }
  return (
    <label className={cx('block', className)}>
      {heading}
      {children}
      {foot}
    </label>
  );
}

const inputCls = 'w-full rounded-lg border border-line bg-white px-3 text-sm text-ink placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-50 disabled:text-slate-500';

export const Input = ({ className, ...p }) => <input className={cx(inputCls, 'h-9', className)} {...p} />;
export const Textarea = ({ className, ...p }) => <textarea className={cx(inputCls, 'py-2', className)} rows={3} {...p} />;
export function Select({ className, options = [], placeholder, ...p }) {
  return (
    <select className={cx(inputCls, 'h-9 pr-8', className)} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-8" />
    </div>
  );
}

export function Checkbox({ label, checked, onChange, description }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg p-1.5 hover:bg-slate-50">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line accent-brand-600" />
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
    </label>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line scroll-thin">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cx(
            '-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm font-semibold transition',
            value === t.value ? 'border-brand-600 text-brand-700' : 'border-transparent text-muted hover:text-ink'
          )}
        >
          {t.label}
          {t.count !== undefined && <span className={cx('rounded-full px-1.5 text-[11px] tabular', value === t.value ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500')}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ Feedback ------------------------------ */

export function Spinner({ label = 'Loading…', className }) {
  return (
    <div className={cx('flex items-center justify-center gap-2 py-10 text-sm text-muted', className)}>
      <Loader2 className="h-4 w-4 animate-spin text-brand-600" /> {label}
    </div>
  );
}

export function EmptyState({ title = 'No records found', message, icon: Icon = Inbox, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="rounded-full bg-slate-100 p-3">
        <Icon className="h-5 w-5 text-slate-400" />
      </div>
      <div className="mt-3 text-sm font-semibold text-ink">{title}</div>
      {message && <div className="mt-1 max-w-sm text-xs text-muted">{message}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        <div className="font-semibold">{error?.status === 403 ? 'Access restricted' : 'Unable to load data'}</div>
        <div className="mt-0.5 text-red-700">{error?.message}</div>
      </div>
      {onRetry && error?.status !== 403 && (
        <Button size="sm" variant="secondary" onClick={() => onRetry()}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Notice({ tone = 'gold', icon: Icon = AlertTriangle, title, children, className }) {
  const t = {
    gold: 'border-gold-300/70 bg-gold-50 text-gold-700',
    green: 'border-brand-200 bg-brand-50 text-brand-800',
    slate: 'border-line bg-slate-50 text-ink-soft',
    red: 'border-red-200 bg-red-50 text-red-800',
  };
  return (
    <div className={cx('flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs', t[tone], className)}>
      <Icon className="mt-px h-4 w-4 shrink-0" />
      <div>
        {title && <div className="font-bold">{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------ Table ------------------------------ */

export function Table({ columns, rows, rowKey = '_id', onRowClick, empty, loading, dense, rowClass }) {
  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="w-full min-w-max text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-slate-50/80">
            {columns.map((c) => (
              <th key={c.key || c.label} className={cx('whitespace-nowrap px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-muted', c.align === 'right' && 'text-right', c.className)}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {loading && !rows?.length ? (
            <tr>
              <td colSpan={columns.length}>
                <Spinner />
              </td>
            </tr>
          ) : !rows?.length ? (
            <tr>
              <td colSpan={columns.length}>{empty || <EmptyState />}</td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr
                key={r[rowKey] ?? i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cx(onRowClick && 'cursor-pointer hover:bg-brand-50/40', rowClass?.(r))}
              >
                {columns.map((c) => (
                  <td key={c.key || c.label} className={cx('whitespace-nowrap px-4 text-ink-soft', dense ? 'py-2' : 'py-3', c.align === 'right' && 'text-right tabular', c.cellClass)}>
                    {c.render ? c.render(r) : r[c.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pages, total, onChange, limit }) {
  if (!total) return null;
  const start = (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-xs text-muted">
      <span className="tabular">
        {start.toLocaleString()}–{end.toLocaleString()} of {total.toLocaleString()}
      </span>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" icon={ChevronLeft} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page" />
        <span className="px-2 tabular">
          Page {page} of {pages}
        </span>
        <Button size="sm" variant="ghost" icon={ChevronRight} disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page" />
      </div>
    </div>
  );
}

/* ------------------------------ Modal ------------------------------ */

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const sizes = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-brand-950/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={cx('flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-pop sm:rounded-2xl', sizes[size])} role="dialog" aria-modal="true">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-ink">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-muted hover:bg-slate-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 scroll-thin">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-slate-50/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/* ------------------------------ Misc ------------------------------ */

export function ProgressBar({ value, tone = 'brand', className }) {
  const c = { brand: 'bg-brand-600', gold: 'bg-gold-500', red: 'bg-red-600' };
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-slate-100', className)}>
      <div className={cx('h-full rounded-full transition-all duration-700', c[tone])} style={{ width: `${Math.max(0, Math.min(100, value || 0))}%` }} />
    </div>
  );
}

export function KeyValue({ items, cols = 2 }) {
  return (
    <dl className={cx('grid gap-x-6 gap-y-3', cols === 3 ? 'sm:grid-cols-3' : cols === 1 ? '' : 'sm:grid-cols-2')}>
      {items.filter(Boolean).map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{k}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-ink">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/* Official logo: loaded only if supplied in src/assets/brand. Never fabricated. */
const logoModules = import.meta.glob('../assets/brand/apc-logo.{png,svg,jpg,webp}', { eager: true, import: 'default' });
export const officialLogo = Object.values(logoModules)[0] || null;

export function BrandMark({ compact = false, light = true }) {
  return (
    <div className="flex items-center gap-3">
      {officialLogo ? (
        <img src={officialLogo} alt="APC logo" className="h-10 w-10 shrink-0 rounded-md bg-white object-contain p-0.5" />
      ) : (
        <div className={cx('flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-md border', light ? 'border-gold-500/60 bg-brand-800' : 'border-brand-200 bg-brand-50')}>
          <span className={cx('text-[13px] font-black leading-none tracking-tight', light ? 'text-white' : 'text-brand-700')}>APC</span>
          <span className="mt-0.5 h-0.5 w-5 rounded bg-gold-500" />
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className={cx('text-[15px] font-black tracking-tight', light ? 'text-white' : 'text-brand-800')}>
            APC LAGOS
          </div>
          <div className={cx('text-[9.5px] font-semibold uppercase tracking-[0.16em]', light ? 'text-brand-200' : 'text-muted')}>Situation Room</div>
        </div>
      )}
    </div>
  );
}
