import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Radar, Landmark, Map as MapIcon, Building2, Activity, Users, FileText, AlertTriangle, ShieldCheck,
  BarChart3, FileBarChart, UserCog, ScrollText, Settings, Bell, Menu, X, LogOut, Wifi, WifiOff, Loader2, CheckCheck,
  CheckCircle2, Info, XCircle, CalendarClock, ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { BrandMark, cx } from '../components/ui';
import { fmtDate, timeAgo } from '../utils/format';

export const NAV = [
  { section: 'Command' },
  { to: '/', label: 'Executive Overview', icon: LayoutDashboard, perm: 'dashboard:view', end: true },
  { to: '/monitoring', label: 'Election Monitoring', icon: Radar, perm: 'dashboard:view' },
  { section: 'Administrative Structure' },
  { to: '/lgas', label: 'LGA Management', icon: Landmark, perm: 'dashboard:view' },
  { to: '/wards', label: 'Ward Management', icon: MapIcon, perm: 'dashboard:view' },
  { to: '/polling-units', label: 'Polling Unit Directory', icon: Building2, perm: 'dashboard:view' },
  { section: 'Field' },
  { to: '/field-operations', label: 'Field Operations', icon: Activity, perm: 'agents:view' },
  { to: '/agents', label: 'Field Agents', icon: Users, perm: 'agents:view' },
  { to: '/reports', label: 'Field Reports', icon: FileText, perm: 'reports:view' },
  { to: '/incidents', label: 'Incident Management', icon: AlertTriangle, perm: 'incidents:view' },
  { to: '/verification', label: 'Verification Centre', icon: ShieldCheck, perm: 'reports:verify' },
  { section: 'Intelligence' },
  { to: '/analytics', label: 'Analytics and Insights', icon: BarChart3, perm: 'analytics:view' },
  { to: '/situation-reports', label: 'Situation Reports', icon: FileBarChart, perm: 'sitreps:view' },
  { section: 'Administration' },
  { to: '/users', label: 'User Management', icon: UserCog, perm: 'users:view' },
  { to: '/audit-logs', label: 'Audit Logs', icon: ScrollText, perm: 'audit:view' },
  { to: '/settings', label: 'System Settings', icon: Settings, perm: 'settings:view' },
];

function Sidebar({ onNavigate }) {
  const { can, user } = useAuth();
  const items = NAV.filter((n, i) => {
    if (n.section) {
      // Show a section heading only if any following item (before next section) is visible.
      for (let j = i + 1; j < NAV.length && !NAV[j].section; j++) if (can(NAV[j].perm)) return true;
      return false;
    }
    return can(n.perm);
  });
  return (
    <div className="sidebar-texture flex h-full flex-col">
      <div className="border-b border-white/10 px-5 py-5">
        <BrandMark />
        <p className="mt-3 text-[10.5px] leading-snug text-brand-200/80">Election Operations and Situation Room</p>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3 scroll-thin">
        {items.map((n) =>
          n.section ? (
            <div key={n.section} className="px-3 pb-1.5 pt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-300/60">
              {n.section}
            </div>
          ) : (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cx(
                  'group relative mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition',
                  isActive ? 'bg-white/10 text-white' : 'text-brand-100/75 hover:bg-white/5 hover:text-white'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-gold-400" />}
                  <n.icon className={cx('h-4 w-4 shrink-0', isActive ? 'text-gold-400' : 'text-brand-300/70 group-hover:text-brand-100')} />
                  {n.label}
                </>
              )}
            </NavLink>
          )
        )}
      </nav>
      <div className="border-t border-white/10 px-5 py-4 text-[11px] text-brand-200/70">
        <div className="font-semibold text-brand-100">{user?.roleLabel}</div>
        {user?.assignedLga && <div>{user.assignedLga.name} LGA{user.assignedWard ? ` · ${user.assignedWard.name}` : ''}</div>}
      </div>
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="hidden text-right leading-tight xl:block">
      <div className="font-mono text-[13px] font-semibold text-ink tabular">
        {now.toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos' })} <span className="text-[10px] text-muted">WAT</span>
      </div>
      <div className="text-[11px] text-muted">{now.toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</div>
    </div>
  );
}

export function ConnectionPill({ compact }) {
  const { connection } = useApp();
  const map = {
    online: { cls: 'bg-brand-50 text-brand-700 ring-brand-200', icon: Wifi, label: 'Live' },
    connecting: { cls: 'bg-gold-50 text-gold-700 ring-gold-300/60', icon: Loader2, label: 'Connecting' },
    offline: { cls: 'bg-red-50 text-red-700 ring-red-200', icon: WifiOff, label: 'Offline' },
  };
  const s = map[connection.status];
  return (
    <div className={cx('flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset', s.cls)} title={connection.message}>
      {connection.status === 'online' ? <span className="pulse-dot h-2 w-2 rounded-full bg-brand-500" /> : <s.icon className={cx('h-3.5 w-3.5', connection.status === 'connecting' && 'animate-spin')} />}
      {!compact && <span>{connection.status === 'online' ? s.label : connection.message || s.label}</span>}
    </div>
  );
}

function EventSelector() {
  const { meta, eventId, setEventId, event } = useApp();
  if (!meta) return null;
  return (
    <div className="relative flex min-w-0 items-center gap-2 rounded-lg border border-line bg-white py-1 pl-2.5 pr-1">
      <CalendarClock className="h-4 w-4 shrink-0 text-brand-600" />
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold uppercase tracking-wider text-muted">Election event</div>
        <select
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          className="-ml-0.5 max-w-[150px] truncate bg-transparent pr-5 text-[13px] font-semibold text-ink focus:outline-none sm:max-w-[300px]"
          aria-label="Select election event"
        >
          {meta.events.map((e) => (
            <option key={e._id} value={e._id}>
              {e.name} {e.status === 'closed' ? '(closed)' : ''}
            </option>
          ))}
        </select>
      </div>
      {event && (
        <span className={cx('hidden rounded px-1.5 py-0.5 text-[10px] font-bold uppercase md:inline', event.status === 'active' ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600')}>
          {event.status}
        </span>
      )}
    </div>
  );
}

function Notifications() {
  const { notifications, markAllRead, markRead } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const navigate = useNavigate();
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-lg p-2 text-ink-soft hover:bg-slate-100" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {notifications.unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular">
            {notifications.unread > 99 ? '99+' : notifications.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-[900] mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-sm font-bold">Notifications</span>
            {notifications.unread > 0 && (
              <button onClick={markAllRead} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto scroll-thin">
            {!notifications.items.length && <div className="px-4 py-8 text-center text-xs text-muted">No notifications yet.</div>}
            {notifications.items.map((n) => (
              <button
                key={n._id}
                onClick={() => {
                  if (!n.read) markRead(n._id).catch(() => {});
                  setOpen(false);
                  if (n.link) navigate(n.link);
                }}
                className={cx('block w-full border-b border-line/60 px-4 py-2.5 text-left hover:bg-slate-50', !n.read && 'bg-brand-50/50')}
              >
                <div className="flex items-start gap-2">
                  {!n.read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />}
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-ink">{n.title}</div>
                    {n.message && <div className="line-clamp-2 text-xs text-muted">{n.message}</div>}
                    <div className="mt-0.5 text-[10.5px] text-slate-400">{timeAgo(n.createdAt)}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const initials = user?.name?.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('');
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 hover:bg-slate-100">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">{initials}</span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-[160px] truncate text-[13px] font-semibold text-ink">{user?.name}</span>
          <span className="block text-[11px] text-muted">{user?.roleLabel}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-muted lg:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-[900] mt-2 w-64 overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="border-b border-line px-4 py-3">
            <div className="text-sm font-semibold">{user?.name}</div>
            <div className="truncate text-xs text-muted">{user?.email}</div>
            <div className="mt-1.5 inline-block rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700">{user?.roleLabel}</div>
            {user?.lastLoginAt && <div className="mt-1 text-[11px] text-muted">Last sign-in {fmtDate(user.lastLoginAt)}</div>}
          </div>
          <button onClick={() => logout()} className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function DemoBanner() {
  const { meta } = useApp();
  if (!meta?.demoMode) return null;
  return (
    <div className="no-print relative z-30 flex items-center justify-center gap-2 bg-gold-500 px-3 py-1 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-brand-950">
      <span className="h-1.5 w-1.5 rounded-full bg-brand-950" />
      Demonstration Environment
      <span className="hidden font-medium normal-case tracking-normal text-brand-950/80 sm:inline">— records are simulated and do not represent real election operations</span>
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  const icons = { success: CheckCircle2, error: XCircle, notify: Bell, info: Info };
  const colors = { success: 'text-brand-600', error: 'text-red-600', notify: 'text-gold-600', info: 'text-sky-600' };
  return (
    <div className="no-print pointer-events-none fixed bottom-4 right-4 z-[2000] flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((t) => {
        const Icon = icons[t.tone] || Info;
        const body = (
          <div className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-white p-3.5 shadow-pop">
            <Icon className={cx('mt-0.5 h-5 w-5 shrink-0', colors[t.tone])} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-ink">{t.title}</div>
              {t.message && <div className="mt-0.5 line-clamp-3 text-xs text-muted">{t.message}</div>}
            </div>
            <button onClick={(e) => { e.preventDefault(); dismissToast(t.id); }} className="text-slate-400 hover:text-ink" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
        return t.link ? <Link key={t.id} to={t.link} onClick={() => dismissToast(t.id)}>{body}</Link> : <div key={t.id}>{body}</div>;
      })}
    </div>
  );
}

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { meta } = useApp();
  const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);

  return (
    <div className="flex h-full flex-col">
      <DemoBanner />
      <div className="flex min-h-0 flex-1">
        <aside className="no-print hidden w-64 shrink-0 lg:block">
          <Sidebar />
        </aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-[950] lg:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
            <div className="absolute inset-y-0 left-0 w-72 shadow-pop">
              <Sidebar onNavigate={() => setMobileOpen(false)} />
            </div>
            <button className="absolute left-[296px] top-4 rounded-full bg-white p-1.5" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print z-20 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6">
            <button className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <EventSelector />
            <div className="flex-1" />
            <Clock />
            <ConnectionPill compact={false} />
            <Notifications />
            <UserMenu />
          </header>
          {meta?.settings?.operationalNotice && (
            <div className="no-print border-b border-brand-200 bg-brand-50 px-6 py-2 text-xs font-medium text-brand-800">{meta.settings.operationalNotice}</div>
          )}
          <main className="min-h-0 flex-1 overflow-y-auto scroll-thin">
            <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
      <Toasts />
    </div>
  );
}
