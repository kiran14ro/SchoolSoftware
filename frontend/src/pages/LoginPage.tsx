import React from 'react';
import { Navigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { THEMES, themeInputCls } from '../components/CuteUI';

export default function LoginPage() {
  const { user, login, loading } = useAuth();
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const submittingRef = React.useRef(false);

  // Save/restore through the browser Credential Management API. This lets the
  // browser remember the login without a type="password" field, which is what
  // used to trigger the "Check your saved passwords" prompt.
  const saveCredential = async (u: string, p: string) => {
    try {
      const credentials = (navigator as any).credentials;
      const PasswordCredentialCtor = (window as any).PasswordCredential;
      if (!credentials?.store || !PasswordCredentialCtor) return;
      await credentials.store(
        new PasswordCredentialCtor({ id: u, password: p, name: 'SchoolSoftware' })
      );
    } catch {
      // Browsers may block storage; login itself must still succeed.
    }
  };

  const restoreCredential = React.useCallback(async () => {
    try {
      const credentials = (navigator as any).credentials;
      if (!credentials?.get) return;
      const cred = await credentials.get({ password: true, mediation: 'silent' });
      if (cred?.id && cred?.password) {
        setUsername(cred.id);
        setPassword(cred.password);
      }
    } catch {
      // No saved credential, or the browser blocked silent access.
    }
  }, []);

  React.useEffect(() => {
    void restoreCredential();
  }, [restoreCredential]);

  if (user && !loading) {
    const routes: Record<string, string> = {
      ADMIN: '/', ACCOUNTANT: '/accountant-dashboard', TEACHER: '/', STAFF: '/',
      STUDENT: '/student-dashboard', PARENT: '/parent-dashboard',
      LIBRARIAN: '/', RECEPTIONIST: '/',
    };
    return <Navigate to={routes[user.role] || '/' } replace />;
  }

  const submitLogin = async () => {
    if (submittingRef.current) return;
    setError('');
    const cleanUsername = username.trim();
    if (!cleanUsername) { toast.error('Username is required'); return; }
    if (!password) { toast.error('Password is required'); return; }
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await login(cleanUsername, password);
      void saveCredential(cleanUsername, password);
    } catch (err: any) {
      setError(
        err?.message ||
        'Invalid credentials. Please try again.'
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitLogin();
  };

  const handleEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submitLogin();
    }
  };

  const quickLogin = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500 flex items-center justify-center py-12 px-4 relative overflow-hidden">
      {/* Background decorations */}
      <div className="absolute inset-0">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-white/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-white/10 rounded-full blur-3xl" />
        <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
        <div className="absolute top-16 right-24 text-4xl opacity-30 animate-pulse">☁️</div>
        <div className="absolute bottom-12 left-32 text-3xl opacity-25">✨</div>
        <div className="absolute bottom-24 right-16 text-2xl opacity-20">💫</div>
      </div>

      <div className="relative z-10 w-full max-w-5xl flex items-center gap-12">
        {/* Left side - branding */}
        <div className="hidden lg:flex flex-col flex-1 text-white">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center shadow-lg border border-white/30">
              <span className="text-3xl">🏫</span>
            </div>
            <div>
              <h1 className="text-3xl font-bold font-heading">School ERP</h1>
              <p className="text-sky-100 text-sm">All-in-One Education Management</p>
            </div>
          </div>
          <p className="text-sky-50 text-lg leading-relaxed max-w-md mb-8">
            Complete school management solution for academics, finance, HR, and student services. Simplify your school operations today.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { icon: '📚', label: '50+ Modules', desc: 'Complete ERP' },
              { icon: '🎓', label: 'Student Portal', desc: 'Parent Access' },
              { icon: '💰', label: 'Fee Management', desc: 'Online Payments' },
              { icon: '📊', label: 'Reports', desc: 'Real-time Analytics' },
            ].map((f, i) => (
              <div key={i} className="bg-white/15 backdrop-blur-sm rounded-2xl p-3 border border-white/20 shadow-lg hover:bg-white/25 transition-all">
                <span className="text-xl">{f.icon}</span>
                <p className="text-white font-semibold text-sm mt-1">{f.label}</p>
                <p className="text-sky-100 text-[11px]">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right side - login card */}
        <div className="w-full max-w-md">
          <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl shadow-indigo-900/20 overflow-hidden border border-white/40">

            {/* Gradient header bar */}
            <div className="relative bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 px-8 py-7 text-center overflow-hidden">
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
              <div className="absolute -bottom-12 left-10 w-24 h-24 bg-white/10 rounded-full blur-xl" />
              <div className="relative z-10">
                <div className="mx-auto w-16 h-16 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center shadow-lg border border-white/30 mb-3">
                  <span className="text-3xl">🏫</span>
                </div>
                <h2 className="text-2xl font-extrabold text-white font-heading">Welcome Back 👋</h2>
                <p className="text-sky-100 text-sm mt-1">Sign in to your account</p>
              </div>
            </div>

            <div className="p-8">
              {/* Error */}
              {error && (
                <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-2">
                  <span className="text-base leading-none">⚠️</span>
                  <p className="text-sm text-rose-600">{error}</p>
                </div>
              )}

              {/* Form */}
              {/* The explicit autocomplete hints below prevent the browser from
                  showing its "Check your saved passwords" prompt on this
                  local/offline app. Enter still submits via handleEnter. */}
              <form onSubmit={handleSubmit} autoComplete="off" className="space-y-5">
                <div>
                  <label className="block text-[13px] font-semibold text-slate-600 mb-1.5">
                    👤 Username <span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base">🙂</span>
                    <input
                      type="text"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="go"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      onKeyDown={handleEnter}
                      placeholder="Enter your username"
                      className={`${themeInputCls(THEMES.sky)} pl-10`}
                      disabled={isSubmitting}
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-slate-600 mb-1.5">
                    🔒 Password <span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base">🗝️</span>
                    <input
                      type="text"
                      autoComplete="off"
                      enterKeyHint="go"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      onKeyDown={handleEnter}
                      placeholder="Enter your password"
                      className={`${themeInputCls(THEMES.sky)} pl-10 pr-11 masked-password ${showPassword ? 'revealed' : ''}`}
                      disabled={isSubmitting}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-xl text-slate-400 hover:text-sky-600 hover:bg-sky-50 transition-all text-xs font-bold">
                      {showPassword ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={isSubmitting}
                  className="w-full py-3.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white font-bold rounded-2xl hover:shadow-xl transition-all shadow-lg shadow-sky-200/50 hover:scale-[1.01] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-2 text-sm tracking-wide">
                  {isSubmitting ? (
                    <>
                      <div className="animate-spin h-4 w-4 border-2 border-white/40 border-t-white rounded-full" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      <span>🔑</span>
                      Sign In
                    </>
                  )}
                </button>
              </form>

              {/* Quick login is a LOCAL-DEVELOPMENT convenience only.
                  Vite replaces import.meta.env.DEV with false in production
                  builds, so the credentials are stripped from the bundle. */}
              {import.meta.env.DEV && (
                <div className="mt-6 pt-5 border-t border-slate-100">
                  <p className="text-[11px] text-slate-400 text-center mb-3 font-semibold uppercase tracking-wider">⚡ Quick Login (dev only)</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: 'Admin', u: 'admin', p: 'admin123', color: 'from-sky-500 to-indigo-500' },
                      { label: 'Teacher', u: 'teacher1', p: 'teacher123', color: 'from-emerald-500 to-teal-500' },
                      { label: 'Student', u: 'student1', p: 'student123', color: 'from-violet-500 to-purple-500' },
                      { label: 'Parent', u: 'parent1', p: 'parent123', color: 'from-amber-400 to-orange-500' },
                    ].map(r => (
                      <button key={r.u} type="button" onClick={() => quickLogin(r.u, r.p)}
                        className={`py-2 px-1 bg-gradient-to-r ${r.color} text-white text-[10px] font-bold rounded-xl hover:shadow-md transition-all hover:-translate-y-0.5 text-center shadow-sm`}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: 'Accountant', u: 'accountant', p: 'accountant123', color: 'from-indigo-500 to-violet-500' },
                      { label: 'Staff', u: 'staff1', p: 'staff123', color: 'from-sky-400 to-indigo-400' },
                      { label: 'Librarian', u: 'librarian', p: 'librarian123', color: 'from-violet-500 to-fuchsia-500' },
                      { label: 'Reception', u: 'receptionist', p: 'receptionist123', color: 'from-rose-400 to-sky-500' },
                    ].map(r => (
                      <button key={r.u} type="button" onClick={() => quickLogin(r.u, r.p)}
                        className={`py-2 px-1 bg-gradient-to-r ${r.color} text-white text-[10px] font-bold rounded-xl hover:shadow-md transition-all hover:-translate-y-0.5 text-center shadow-sm`}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <p className="text-center text-sky-100 text-[11px] mt-6 font-medium">School ERP v1.0 — Nepal 💙</p>
        </div>
      </div>
    </div>
  );
}
