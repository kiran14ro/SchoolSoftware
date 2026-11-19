import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { auth } from '../api';

/** One-click auto-login (used by start-accountant.bat).
 *  URL carries short-lived JWTs: /autologin?access=...&refresh=...
 *  Tokens go straight to localStorage (same keys as normal login),
 *  profile is verified, then role dashboard opens. Nothing is stored
 *  besides the standard auth tokens.
 */
export default function AutoLoginPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    const access = params.get('access') || '';
    const refresh = params.get('refresh') || '';
    if (!access) {
      setError('Login link invalid chha. start-accountant.bat bata feri kholnuhos.');
      return;
    }
    localStorage.setItem('access_token', access);
    if (refresh) localStorage.setItem('refresh_token', refresh);
    auth.profile()
      .then(() => nav('/', { replace: true }))
      .catch(() => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        setError('Auto-login fail bhayo (link expire?). Normal login garnuhos.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-gradient-to-br from-sky-50 via-indigo-50 to-violet-50 px-4 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-rose-200/30 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-sky-200/30 rounded-full blur-3xl" />
        <div className="relative z-10 bg-white/85 backdrop-blur-xl rounded-3xl border border-white/90 shadow-2xl shadow-sky-200/40 p-8 max-w-sm text-center animate-fadeIn">
          <div className="w-20 h-20 bg-gradient-to-br from-rose-100 via-sky-100 to-indigo-100 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-inner">
            <span className="text-4xl">🔒</span>
          </div>
          <p className="text-slate-700 font-semibold mb-4">{error}</p>
          <Link to="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
            <span>🔑</span> Login page
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center h-screen bg-gradient-to-br from-sky-50 via-indigo-50 to-violet-50 px-4 relative overflow-hidden">
      <div className="absolute -top-24 -right-24 w-80 h-80 bg-sky-200/30 rounded-full blur-3xl" />
      <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-violet-200/30 rounded-full blur-3xl" />
      <div className="relative z-10 bg-white/85 backdrop-blur-xl rounded-3xl border border-white/90 shadow-2xl shadow-sky-200/40 p-8 text-center animate-fadeIn">
        <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gradient-to-r from-sky-400 via-indigo-500 to-violet-500 animate-spin flex items-center justify-center">
          <div className="w-14 h-14 bg-white rounded-full" />
        </div>
        <h2 className="text-base font-bold text-slate-800 font-heading">Accountant login hudai chha…</h2>
        <p className="text-xs text-slate-400 mt-1">⏳ Almost there — just a moment!</p>
      </div>
    </div>
  );
}
