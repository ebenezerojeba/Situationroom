import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, AreaChart, Area,
  PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';
import { EmptyState } from './ui';
import { BarChart3 } from 'lucide-react';
import { fmtTime, fmtDate } from '../utils/format';

export const PALETTE = {
  green: '#0b6b3a',
  greenLight: '#74bd92',
  gold: '#d4a017',
  slate: '#a7b1ba',
  orange: '#c2410c',
  red: '#b42318',
  blue: '#2563a8',
  violet: '#6d4fc2',
};
export const SERIES = ['#0b6b3a', '#d4a017', '#2563a8', '#c2410c', '#6d4fc2', '#5f8f73', '#8a96a0'];

const axis = { fontSize: 11, fill: '#66737f' };
const grid = { stroke: '#edf1ef', strokeDasharray: '0' };

function TipBox({ active, payload, label, labelFormatter, valueSuffix = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-pop">
      <div className="mb-1 font-semibold text-ink">{labelFormatter ? labelFormatter(label) : label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-ink-soft">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || p.fill }} />
          <span>{p.name}:</span>
          <span className="font-semibold text-ink tabular">
            {Number(p.value).toLocaleString()}
            {valueSuffix}
          </span>
        </div>
      ))}
    </div>
  );
}

const Empty = ({ height }) => (
  <div style={{ height }} className="flex items-center justify-center">
    <EmptyState icon={BarChart3} title="No data yet" message="Figures will appear as records are submitted." />
  </div>
);

/** Horizontal stacked bars: reporting vs not reporting per LGA/ward. */
export function CoverageBars({ rows, height = 420 }) {
  if (!rows?.length) return <Empty height={height} />;
  const data = rows.map((r) => ({ name: r.name, Verified: r.verified, Pending: Math.max(0, r.reporting - r.verified), 'Not reporting': r.notReporting, pct: r.coveragePct }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 4 }} barCategoryGap={4}>
        <CartesianGrid {...grid} horizontal={false} />
        <XAxis type="number" tick={axis} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={{ ...axis, fill: '#3e4c59' }} width={112} axisLine={false} tickLine={false} interval={0} />
        <Tooltip content={<TipBox />} cursor={{ fill: '#f3f7f4' }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
        <Bar dataKey="Verified" stackId="a" fill={PALETTE.green} />
        <Bar dataKey="Pending" name="Awaiting verification" stackId="a" fill={PALETTE.gold} />
        <Bar dataKey="Not reporting" stackId="a" fill="#dfe5e2" radius={[0, 3, 3, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ReportsOverTime({ series, unit = 'hour', height = 260, cumulative = true }) {
  if (!series?.length) return <Empty height={height} />;
  const fmt = (v) => (unit === 'day' ? fmtDate(v) : fmtTime(v));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={series} margin={{ left: -12, right: 8, top: 8 }}>
        <defs>
          <linearGradient id="gReceived" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={PALETTE.green} stopOpacity={0.28} />
            <stop offset="100%" stopColor={PALETTE.green} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid {...grid} vertical={false} />
        <XAxis dataKey="bucket" tickFormatter={fmt} tick={axis} axisLine={false} tickLine={false} minTickGap={20} />
        <YAxis yAxisId="l" tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />
        {cumulative && <YAxis yAxisId="r" orientation="right" tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />}
        <Tooltip content={<TipBox labelFormatter={(v) => (unit === 'day' ? fmtDate(v) : `${fmtDate(v)} ${fmtTime(v)}`)} />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
        <Area yAxisId="l" type="monotone" dataKey="received" name={`Received per ${unit}`} stroke={PALETTE.green} strokeWidth={2} fill="url(#gReceived)" />
        <Area yAxisId="l" type="monotone" dataKey="verified" name="Verified" stroke={PALETTE.gold} strokeWidth={2} fill="transparent" />
        {cumulative && <Line yAxisId="r" type="monotone" dataKey="cumulative" name="Cumulative" stroke={PALETTE.blue} strokeDasharray="4 3" dot={false} />}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, height = 220, centerLabel, centerValue }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) return <Empty height={height} />;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={1.5} stroke="none" isAnimationActive>
              {data.map((d, i) => (
                <Cell key={d.name} fill={d.color || SERIES[i % SERIES.length]} />
              ))}
            </Pie>
            <Tooltip content={<TipBox />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-2xl font-extrabold text-ink tabular">{centerValue ?? total.toLocaleString()}</div>
          {centerLabel && <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">{centerLabel}</div>}
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5 text-xs">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: d.color || SERIES[i % SERIES.length] }} />
            <span className="min-w-0 flex-1 truncate text-ink-soft" title={d.name}>{d.name}</span>
            <span className="font-semibold text-ink tabular">{d.value.toLocaleString()}</span>
            <span className="w-9 shrink-0 text-right text-muted tabular">{((d.value / total) * 100).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SimpleBars({ data, bars, height = 260, layout = 'horizontal', xKey = 'name', stacked }) {
  if (!data?.length) return <Empty height={height} />;
  const vertical = layout === 'vertical';
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={layout} margin={{ left: vertical ? 4 : -12, right: 12, top: 8 }}>
        <CartesianGrid {...grid} vertical={vertical} horizontal={!vertical} />
        {vertical ? (
          <>
            <XAxis type="number" tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />
            <YAxis type="category" dataKey={xKey} tick={{ ...axis, fill: '#3e4c59' }} width={150} axisLine={false} tickLine={false} interval={0} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} tick={axis} axisLine={false} tickLine={false} interval={0} angle={data.length > 8 ? -35 : 0} textAnchor={data.length > 8 ? 'end' : 'middle'} height={data.length > 8 ? 70 : 30} />
            <YAxis tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />
          </>
        )}
        <Tooltip content={<TipBox />} cursor={{ fill: '#f3f7f4' }} />
        {bars.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />}
        {bars.map((b, i) => (
          <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color || SERIES[i]} stackId={stacked ? 's' : undefined} radius={stacked ? 0 : vertical ? [0, 3, 3, 0] : [3, 3, 0, 0]} maxBarSize={34} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CheckInLine({ timeline, height = 200 }) {
  if (!timeline?.length) return <Empty height={height} />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={timeline} margin={{ left: -12, right: 8, top: 8 }}>
        <CartesianGrid {...grid} vertical={false} />
        <XAxis dataKey="bucket" tickFormatter={fmtTime} tick={axis} axisLine={false} tickLine={false} />
        <YAxis tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip content={<TipBox labelFormatter={(v) => fmtTime(v)} />} />
        <Line type="monotone" dataKey="cumulative" name="Agents checked in" stroke={PALETTE.green} strokeWidth={2.2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
