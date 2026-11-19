export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-50 via-indigo-50 to-violet-50 px-4 relative overflow-hidden">
      <div className="absolute -top-24 -right-24 w-80 h-80 bg-sky-200/30 rounded-full blur-3xl" />
      <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-violet-200/30 rounded-full blur-3xl" />

      <div className="relative z-10 bg-white/80 backdrop-blur-xl rounded-3xl border border-white/90 shadow-2xl shadow-sky-200/40 p-8 text-center max-w-md animate-fadeIn">
        <div className="w-20 h-20 bg-gradient-to-br from-sky-100 via-indigo-100 to-rose-100 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-inner">
          <span className="text-4xl">🔒</span>
        </div>
        <h1 className="font-heading font-extrabold text-xl text-slate-800 mb-2">🚫 Permission Denied</h1>
        <p className="text-sm text-slate-500">
          You don't have permission to access this page. Please contact your administrator if you believe this is an error.
        </p>
        <div className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50">
          <span>🏫</span> Back to your school dashboard
        </div>
      </div>
    </div>
  );
}
