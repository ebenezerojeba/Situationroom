import { Outlet } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from '../components/ui';
import { DemoBanner, Toasts, ConnectionPill } from './AppLayout';

/** Mobile-first shell for field observers. */
export default function FieldLayout() {
  const { user, logout } = useAuth();
  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <DemoBanner />
      <header className="sticky top-0 z-30 bg-brand-900 text-white shadow">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <BrandMark />
          <div className="flex items-center gap-2">
            <ConnectionPill compact />
            <button onClick={() => logout()} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-brand-100 hover:bg-white/10" aria-label="Sign out">
              <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
        <div className="h-0.5 bg-gold-500" />
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 pt-5">
        <div className="mb-4 text-xs text-muted">
          Signed in as <span className="font-semibold text-ink">{user?.name}</span> · Field Observer
        </div>
        <Outlet />
      </main>
      <Toasts />
    </div>
  );
}
