import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import type { SetupGroup } from '../setup/types';
import { Spinner } from '../setup/ui';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { academicYears } from '../api';
import { SETUP_GROUPS } from '../setup/registry';
import { Panel } from '../components/CuteUI';

type AnyGroup = SetupGroup<any>;

export default function SetupDetailPage() {
  const { group: groupKey, tab: tabKey } = useParams<{ group?: string; tab?: string }>();
  const navigate = useNavigate();

  const group = SETUP_GROUPS.find((g) => g.key === groupKey) || SETUP_GROUPS[0];
  const activeTab = group.tabs.find((t) => t.key === tabKey) || group.tabs[0];

  const goToTab = (gKey: string, tKey: string) => navigate(`/setup/${gKey}/${tKey}`);
  const goToGroup = (gKey: string) => {
    const g = SETUP_GROUPS.find((x) => x.key === gKey) || group;
    navigate(`/setup/${gKey}/${g.tabs[0].key}`);
  };

  return (
    <div className="setup-refresh setup-detail animate-fadeIn space-y-4 setup-cute-page">
      <div className="setup-detail-hero">
        <button
          onClick={() => navigate('/setup')}
          className="setup-back-btn"
          aria-label="Back to setup"
        >
          ← Setup
        </button>
        <div className="setup-detail-hero__body">
          <span className="setup-detail-hero__icon">{group.icon}</span>
          <div className="min-w-0">
            <p className="setup-detail-hero__crumb">Setup / {group.label}</p>
            <h1 className="setup-detail-hero__title">{group.label}</h1>
            <p className="setup-detail-hero__subtitle">{group.desc}</p>
          </div>
        </div>
        <div className="setup-detail-hero__meta">
          <strong>{group.tabs.length}</strong>
          <span>Sections</span>
        </div>
      </div>

      <SessionBanner />

      <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
        {SETUP_GROUPS.map((g) => (
          <button
            key={g.key}
            onClick={() => goToGroup(g.key)}
            className={`setup-nav-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all shadow-sm whitespace-nowrap ${
              g.key === group.key ? 'is-active' : ''
            }`}
          >
            <span>{g.icon}</span>
            {g.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {group.tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => goToTab(group.key, t.key)}
            className={`setup-tab-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all whitespace-nowrap ${
              t.key === activeTab.key ? 'is-active' : ''
            }`}
          >
            <span>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      <Panel className="setup-content-panel">
        <div className="p-4">
          <Suspense fallback={<Spinner />}>
            <TabBody group={group} tab={activeTab} />
          </Suspense>
        </div>
      </Panel>
    </div>
  );
}

function TabBody({ group, tab }: { group: AnyGroup; tab: any }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(!!group.load);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let alive = true;
    setError(null);
    if (group.load) {
      setLoading(true);
      group
        .load()
        .then((d) => {
          if (alive) setData(d);
        })
        .catch((e: any) => {
          if (alive) {
            const msg = e?.message || 'Failed to load setup data';
            setError(msg);
            toast.error(msg);
          }
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    } else {
      setData(null);
      setLoading(false);
    }
    return () => {
      alive = false;
    };
  }, [group.key, version]);

  // Spinner only for the *first* load. On a refresh `data` still holds the
  // previous payload, so the tab must stay mounted: swapping it for a spinner
  // here unmounts the whole tab body and throws away whatever the user had
  // selected (class, filters, an open modal) after every single save.
  if (loading && data === null) return <Spinner />;
  if (error && data === null) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <p className="text-sm font-bold text-rose-600 mb-2">Failed to load</p>
        <p className="text-xs text-slate-500 mb-3">{error}</p>
        <button
          onClick={refresh}
          className="px-3 py-1.5 bg-sky-500 text-white text-xs font-bold rounded-full shadow-sm hover:bg-sky-600 transition-all"
        >
          Retry
        </button>
      </div>
    );
  }

  try {
    return tab.render(data, refresh);
  } catch (e: any) {
    return (
      <div className="text-xs text-rose-600">
        Error rendering {tab.label}: {e?.message}
      </div>
    );
  }
}

function SessionBanner() {
  const { currentYear, allYears, loading, setCurrent, refresh } = useActiveAcademicYear();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const copyPrevious = async () => {
    if (!currentYear) return;
    try {
      setBusy(true);
      const res = await academicYears.carryForward(currentYear.id);
      toast.success(`📋 ${res.data.total} setup rows copied from ${res.data.from}`);
      await refresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || 'Nothing to copy');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Panel className="setup-session-panel p-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 animate-pulse shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-28 rounded-full bg-slate-100 animate-pulse" />
            <div className="h-4 w-48 rounded-full bg-slate-100 animate-pulse" />
          </div>
        </div>
      </Panel>
    );
  }

  if (!currentYear) {
    return (
      <Panel className="setup-session-panel p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-400 to-rose-500 text-white flex items-center justify-center text-xl shadow-md shrink-0">
            📅
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-700 font-heading">
              No academic session yet
            </p>
            <p className="text-[11px] text-slate-400">
              Create an academic year before configuring classes, sections and results.
            </p>
          </div>
          <button
            onClick={() => navigate('/setup/academic/session')}
            className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-full shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all"
          >
            ➕ Create Session
          </button>
        </div>
      </Panel>
    );
  }

  const hasChoices = allYears.length > 1;

  return (
    <Panel className="setup-session-panel p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`w-11 h-11 rounded-2xl text-white flex items-center justify-center text-xl shadow-md shrink-0 ${
            currentYear.is_current
              ? 'bg-gradient-to-br from-amber-400 to-orange-500'
              : 'bg-gradient-to-br from-sky-500 to-indigo-500'
          }`}
        >
          📆
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
            Academic Session
          </p>
          <p className="text-sm font-bold text-slate-700 font-heading flex items-center gap-1.5">
            {currentYear.name}
            {currentYear.is_current && <span title="Current session">⭐</span>}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            All setup forms below use this session as the working context.
          </p>
        </div>
        <button
          onClick={copyPrevious}
          disabled={busy}
          title="Copy fee table, CAS setup, salary packages, transport/hostel fares from the previous session"
          className="px-3.5 py-2 bg-white border border-sky-200 text-sky-600 text-xs font-bold rounded-full shadow-sm hover:bg-sky-50 disabled:opacity-50 hover:-translate-y-px active:scale-95 transition-all"
        >
          📋 Copy previous
        </button>
        {hasChoices && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={currentYear.id}
              disabled={busy}
              onChange={async (e) => {
                const id = Number(e.target.value);
                try {
                  setBusy(true);
                  // Save the running session server-side; a local-only change
                  // is undone by refresh() (and by every other page).
                  await academicYears.update(id, { is_current: true });
                  setCurrent(allYears.find((y) => y.id === id)!);
                  toast.success('Session updated');
                  await refresh();
                } catch (err: any) {
                  toast.error(err?.message || 'Failed to switch session');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {allYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                  {y.is_current ? ' (Current)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </Panel>
  );
}
