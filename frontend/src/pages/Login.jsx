import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail, ShieldCheck, Radio, FileCheck2, BarChart3, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { BrandMark, Button, Input, Field, cx } from '../components/ui';

const ROLE_ORDER = ['super_admin', 'state_admin', 'lga_coordinator', 'ward_coordinator', 'field_observer', 'verification_officer', 'viewer'];

export default function Login() {
  const { user, login, sessionMessage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(null);

  useEffect(() => {
    api.get('/auth/demo-accounts').then(setDemo).catch(() => setDemo(null));
  }, []);

  if (user) return <Navigate to={user.role === 'field_observer' ? '/field' : location.state?.from || '/'} replace />;

  const submit = async (e, creds) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(creds?.email || email, creds?.password || password);
      navigate(u.role === 'field_observer' ? '/field' : location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const accounts = demo?.enabled ? [...demo.accounts].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)) : [];

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      {demo?.enabled && (
        <div className="bg-gold-500 px-3 py-1 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-brand-950">Demonstration Environment</div>
      )}
      <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
        {/* Institutional panel */}
        <div className="sidebar-texture relative hidden overflow-hidden px-12 py-12 text-white lg:flex lg:flex-col">
          <div className="absolute -right-24 top-1/3 h-[420px] w-[420px] rounded-full border border-white/5" />
          <div className="absolute -right-10 top-[42%] h-[260px] w-[260px] rounded-full border border-gold-400/10" />
          <BrandMark />
          <div className="mt-auto max-w-lg">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-gold-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-gold-300">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-gold-400" /> Operations command centre
            </div>
            <h1 className="text-4xl font-black leading-[1.08] tracking-tight">
              APC Lagos Election Operations and Situation Room
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-brand-100/80">
              Centralised Election Monitoring, Field Reporting and Operational Intelligence across Lagos State's 20 Local Government Areas.
            </p>
            <div className="mt-10 grid grid-cols-2 gap-4">
              {[
                [Radio, 'Real-time field reporting', 'Polling-unit submissions stream to the command centre as they arrive.'],
                [ShieldCheck, 'Verified information', 'Every report passes structured review with a full audit trail.'],
                [FileCheck2, 'Incident documentation', 'Administrative issues logged, assigned and tracked to resolution.'],
                [BarChart3, 'Executive intelligence', 'Coverage analytics and situation reports generated on demand.'],
              ].map(([Icon, t, d]) => (
                <div key={t} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <Icon className="h-5 w-5 text-gold-400" />
                  <div className="mt-2 text-sm font-bold">{t}</div>
                  <div className="mt-1 text-xs leading-relaxed text-brand-100/60">{d}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-10 text-[11px] text-brand-200/50">Restricted system · Authorised personnel only · All activity is audited</div>
        </div>

        {/* Sign-in */}
        <div className="flex items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-md">
            <div className="mb-8 lg:hidden">
              <div className="inline-block rounded-xl bg-brand-900 p-3">
                <BrandMark />
              </div>
              <h1 className="mt-4 text-xl font-black text-ink">APC Lagos Election Operations and Situation Room</h1>
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-ink">Secure sign-in</h2>
            <p className="mt-1 text-sm text-muted">Use the credentials issued by the Situation Room administrator.</p>

            {(error || sessionMessage) && (
              <div className={cx('mt-5 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm', error ? 'border-red-200 bg-red-50 text-red-800' : 'border-gold-300 bg-gold-50 text-gold-700')}>
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {error || sessionMessage}
              </div>
            )}

            <form onSubmit={submit} className="mt-6 space-y-4">
              <Field label="Email address">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 pl-9" placeholder="name@organisation.ng" />
                </div>
              </Field>
              <Field label="Password">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pl-9" />
                </div>
              </Field>
              <Button type="submit" size="lg" className="w-full" loading={busy}>
                Sign in <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            {accounts.length > 0 && (
              <div className="mt-8 rounded-xl border border-gold-300/60 bg-gold-50/60 p-4">
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-700">Demonstration accounts</div>
                <p className="mt-1 text-xs text-gold-700/80">
                  Fictional identities for presentation only. Password for all: <span className="font-mono font-semibold">{demo.password}</span>
                </p>
                <div className="mt-3 grid gap-1.5">
                  {accounts.map((a) => (
                    <button
                      key={a.email}
                      disabled={busy}
                      onClick={() => submit(null, { email: a.email, password: demo.password })}
                      className="group flex items-center justify-between gap-3 rounded-lg border border-transparent bg-white px-3 py-2 text-left transition hover:border-brand-200 hover:shadow-card"
                    >
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-ink">{a.roleLabel}</span>
                        <span className="block truncate text-[11px] text-muted">{a.description}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-brand-600" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
