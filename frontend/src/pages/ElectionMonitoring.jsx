import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip as LTooltip, useMap } from 'react-leaflet';
import { Radar, Search, Layers, Info, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useApi } from '../hooks/useApi';
import { Card, PageHeader, ErrorState, Spinner, SearchInput, Select, Notice, Pagination, EmptyState, Mono, DemoTag, Button, cx } from '../components/ui';
import PollingUnitDetail, { PuStatusBadge } from '../components/PollingUnitDetail';
import { PU_STATUS, fmtPct, fmtNum, fmtDateTime } from '../utils/format';

const LAGOS_CENTER = [6.53, 3.48];
const LIVE = ['stats:changed', 'pu:status'];

function coverageColor(pct) {
  if (pct >= 75) return '#0b6b3a';
  if (pct >= 50) return '#5f9f78';
  if (pct >= 25) return '#d4a017';
  return '#c2410c';
}

/** Fits the view to all LGA reference points, or flies to the selected LGA. */
function FitView({ target, points }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat},${p.lng}`).join('|');
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], 12, { duration: 0.8 });
    else if (points.length) map.flyToBounds(points.map((p) => [p.lat, p.lng]), { padding: [40, 40], duration: 0.8 });
    else map.setView(LAGOS_CENTER, 10);
  }, [target, key, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function ElectionMonitoring() {
  const { eventId } = useApp();
  const [lgaId, setLgaId] = useState('');
  const [wardId, setWardId] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [openPu, setOpenPu] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [lgaId, wardId, status, debounced]);
  useEffect(() => setWardId(''), [lgaId]);

  const mapData = useApi('/map', { event: eventId }, { refreshOn: LIVE, enabled: !!eventId });
  const wards = useApi('/wards', { lga: lgaId, limit: 200 }, { enabled: !!lgaId });
  const pus = useApi('/polling-units', { event: eventId, lga: lgaId, ward: wardId, status, q: debounced, page, limit: 15 }, { refreshOn: LIVE, enabled: !!eventId });

  const selectedLga = useMemo(() => mapData.data?.lgas.find((l) => l._id === lgaId), [mapData.data, lgaId]);
  const target = selectedLga?.referencePoint?.lat ? selectedLga.referencePoint : null;

  if (mapData.error) return <ErrorState error={mapData.error} onRetry={mapData.reload} />;

  return (
    <div>
      <PageHeader
        eyebrow="Live operations"
        title="Election Monitoring"
        subtitle="Interactive Lagos State monitoring map with LGA reporting coverage and the polling-unit status directory."
      />

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Card title="Lagos State monitoring map" icon={Radar} bodyClass="p-0" className="self-start" actions={selectedLga && <Button size="sm" variant="ghost" icon={X} onClick={() => setLgaId('')}>Reset view</Button>}>
          <div className="relative h-[460px] sm:h-[600px]">
            {!mapData.data ? (
              <Spinner />
            ) : (
              <MapContainer center={LAGOS_CENTER} zoom={10} minZoom={9} maxZoom={17} className="h-full w-full !rounded-none" scrollWheelZoom>
                <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <FitView target={target} points={mapData.data.lgas.filter((l) => l.referencePoint?.lat).map((l) => l.referencePoint)} />
                {mapData.data.lgas
                  .filter((l) => l.referencePoint?.lat)
                  .map((l) => {
                    const st = l.stats || {};
                    const active = l._id === lgaId;
                    return (
                      <CircleMarker
                        key={l._id}
                        center={[l.referencePoint.lat, l.referencePoint.lng]}
                        radius={10 + Math.sqrt(st.pollingUnits || 1) * 1.6}
                        pathOptions={{ color: active ? '#04301c' : '#ffffff', weight: active ? 3 : 2, fillColor: coverageColor(st.coveragePct || 0), fillOpacity: 0.85 }}
                        eventHandlers={{ click: () => setLgaId(l._id) }}
                      >
                        <LTooltip direction="top" offset={[0, -8]}>
                          <div className="text-xs">
                            <div className="font-bold">{l.name} LGA</div>
                            <div>Coverage: <b>{fmtPct(st.coveragePct)}</b> ({fmtNum(st.reporting)}/{fmtNum(st.pollingUnits)} PUs)</div>
                            <div>Verified: {fmtNum(st.verified)} · Awaiting: {fmtNum(st.awaiting)}</div>
                            <div>Open incidents: {fmtNum(st.openIncidents)}</div>
                            <div className="mt-1 text-[10px] text-slate-500">Approximate LGA reference point</div>
                          </div>
                        </LTooltip>
                      </CircleMarker>
                    );
                  })}
                {mapData.data.pollingUnits.map((p) => (
                  <CircleMarker
                    key={p._id}
                    center={[p.location.lat, p.location.lng]}
                    radius={6}
                    pathOptions={{ color: '#fff', weight: 1.5, fillColor: PU_STATUS[p.reporting.status].color, fillOpacity: 1 }}
                    eventHandlers={{ click: () => setOpenPu(p._id) }}
                  >
                    <LTooltip>{p.code} — {PU_STATUS[p.reporting.status].label}</LTooltip>
                  </CircleMarker>
                ))}
              </MapContainer>
            )}

          </div>
          {/* Legend */}
          <div className="grid gap-4 border-t border-line px-5 py-3 text-[11px] sm:grid-cols-[auto_1fr_auto]">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-muted">
              <Layers className="h-3.5 w-3.5" /> Legend
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-ink">LGA coverage</span>
              {[['≥ 75%', '#0b6b3a'], ['50–74%', '#5f9f78'], ['25–49%', '#d4a017'], ['< 25%', '#c2410c']].map(([l, c]) => (
                <span key={l} className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full border-2 border-white shadow" style={{ background: c }} /> {l}
                </span>
              ))}
              <span className="ml-2 font-semibold text-ink">Polling-unit status</span>
              {Object.entries(PU_STATUS).map(([k, v]) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: v.color }} /> {v.label}
                </span>
              ))}
            </div>
            <div className="text-[10px] leading-snug text-muted sm:max-w-[190px]">Circle size reflects polling-unit count. LGA markers use approximate reference points.</div>
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-5">
          {selectedLga ? (
            <Card title={`${selectedLga.name} LGA`} subtitle="Selected local government area">
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  ['Coverage', fmtPct(selectedLga.stats?.coveragePct)],
                  ['Reporting', `${fmtNum(selectedLga.stats?.reporting)}/${fmtNum(selectedLga.stats?.pollingUnits)}`],
                  ['Open incidents', fmtNum(selectedLga.stats?.openIncidents)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-slate-50 py-2">
                    <div className="text-lg font-extrabold tabular">{v}</div>
                    <div className="text-[10.5px] uppercase tracking-wide text-muted">{k}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Wards ({wards.data?.total ?? '…'})</div>
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto scroll-thin">
                  <button onClick={() => setWardId('')} className={cx('rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', !wardId ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-line hover:bg-slate-50')}>
                    All wards
                  </button>
                  {wards.data?.items.map((w) => (
                    <button key={w._id} onClick={() => setWardId(w._id)} className={cx('rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', wardId === w._id ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-ink-soft ring-line hover:bg-slate-50')}>
                      {w.name.replace(`${selectedLga.name} `, '')} <span className="opacity-70">({w.pollingUnits})</span>
                    </button>
                  ))}
                </div>
              </div>
            </Card>
          ) : (
            <Notice tone="slate" icon={Info} title="Select an LGA">
              Click an LGA marker on the map, or choose one below, to view its wards and polling-unit records.
            </Notice>
          )}

          <Card title="Polling-unit records" icon={Search} bodyClass="p-0" className="flex-1">
            <div className="grid gap-2 border-b border-line p-4 sm:grid-cols-2">
              <SearchInput value={q} onChange={setQ} placeholder="Search PU code or name…" className="sm:col-span-2" />
              <Select value={lgaId} onChange={(e) => setLgaId(e.target.value)} placeholder="All LGAs" options={(mapData.data?.lgas || []).map((l) => ({ value: l._id, label: l.name })).sort((a, b) => a.label.localeCompare(b.label))} />
              <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={Object.entries(PU_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
            </div>
            {pus.data?.summary && (
              <div className="grid grid-cols-4 border-b border-line text-center">
                {Object.entries(PU_STATUS).map(([k, v]) => (
                  <button key={k} onClick={() => setStatus(status === k ? '' : k)} className={cx('px-1 py-2 hover:bg-slate-50', status === k && 'bg-slate-50')}>
                    <div className="text-base font-extrabold tabular" style={{ color: v.color }}>{fmtNum(pus.data.summary[k])}</div>
                    <div className="text-[9.5px] font-semibold uppercase leading-tight text-muted">{v.short}</div>
                  </button>
                ))}
              </div>
            )}
            {pus.error ? (
              <div className="p-4"><ErrorState error={pus.error} onRetry={pus.reload} /></div>
            ) : !pus.data ? (
              <Spinner />
            ) : !pus.data.items.length ? (
              <EmptyState title="No polling units match" message="Adjust the filters or search term." />
            ) : (
              <ul className="divide-y divide-line/60">
                {pus.data.items.map((p) => (
                  <li key={p._id}>
                    <button onClick={() => setOpenPu(p._id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PU_STATUS[p.reporting.status].color }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <Mono className="text-ink">{p.code}</Mono>
                          {p.isDemo && <DemoTag />}
                        </span>
                        <span className="block truncate text-xs text-muted">{p.name}</span>
                      </span>
                      <span className="flex flex-col items-end gap-0.5">
                        <PuStatusBadge status={p.reporting.status} />
                        <span className="text-[10.5px] text-muted">{p.reporting.lastReportAt ? `Last report ${fmtDateTime(p.reporting.lastReportAt)}` : 'No report timestamp'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {pus.data && <Pagination page={pus.data.page} pages={pus.data.pages} total={pus.data.total} limit={pus.data.limit} onChange={setPage} />}
          </Card>
        </div>
      </div>

      <Notice tone="slate" icon={Info} className="mt-5" title="About map accuracy">
        Polling units are plotted only where verified coordinates exist ({fmtNum(mapData.data?.pollingUnits.length ?? 0)} currently). Polling units without verified coordinates are listed in the searchable directory instead of being placed at inaccurate positions. LGA markers sit at approximate LGA reference points.
      </Notice>

      <PollingUnitDetail id={openPu} onClose={() => setOpenPu(null)} />
    </div>
  );
}

