import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import type { SetupGroup } from './types';
import { Spinner } from './ui';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { academicYears } from '../api';
import {
  THEMES, type Theme, PageHeader, StatCard, TabCards, Chips, Panel,
  themeInputCls,
} from '../components/CuteUI';

type AnyGroup = SetupGroup<any>;

/**
 * Generic renderer for the Setup page. Groups, tabs, theming and data loading
 * all come from the registry, so a new setup feature never requires touching
 * this file - only `registry.tsx`.
 *
 * The selected group/tab lives in the URL (?group=&tab=) so a reload, a shared
 * link or the back button all land on the same place.
 */
export default function SetupShell({ groups, initialGroup }: { groups: AnyGroup[]; initialGroup?: string }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const group = groups.find(g => g.key === params.get('group'))
    || groups.find(g => g.key === initialGroup)
    || groups[0];
  const activeTab = group.tabs.find(t => t.key === params.get('tab')) || group.tabs[0];

  const select = (key: 'group' | 'tab', value: string) => {
    if (key === 'group') {
      const g = groups.find(x => x.key === value) || group;
      const t = g.tabs[0];
      navigate(`/setup/${g.key}/${t.key}`);
      return;
    }
    navigate(`/setup/${group.key}/${value}`);
  };

  return (
    <div className="setup-refresh setup-home animate-fadeIn space-y-4 setup-cute-page">
      <PageHeader dense theme={THEMES.sky} emoji="🛠️" title="Setup"
        subtitle="Centralized configuration for your school management system 💙"
        decor={['⚙️', '✨', '💫']}
        badge={{ emoji: group.icon, value: groups.length, label: 'Groups' }} />

      <SessionBanner />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {groups.map(g => (
          <StatCard key={g.key} dense theme={THEMES.sky} emoji={g.icon} label={g.label}
            value={g.tabs.length} tint={g.key === group.key ? 'bg-sky-500' : 'bg-slate-300'}
            hint={g.desc} />
        ))}
      </div>

      <TabCards dense theme={THEMES.sky} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        tabs={groups.map(g => ({ key: g.key, label: g.label, desc: g.desc, emoji: g.icon, count: g.tabs.length }))}
        active={group.key} onChange={k => select('group', k)} />

      <GroupPanel key={group.key} group={group} tab={activeTab} onSelectTab={key => select('tab', key)} />
    </div>
  );
}

/**
 * The session every setup group is configured against. Without this the page
 * silently used whichever year the context happened to hold, which was the
 * usual reason "I changed it in Academic Setup but here it's still the old one".
 */
function SessionBanner() {
  const { currentYear, allYears, loading, setCurrent, refresh } = useActiveAcademicYear();
  const navigate = useNavigate();
  const inp = themeInputCls(THEMES.sky);
  const [busy, setBusy] = useState(false);

  const copyPrevious = async () => {
    if (!currentYear) return;
    setBusy(true);
    try {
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
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-400 to-rose-500 text-white flex items-center justify-center text-xl shadow-md shrink-0">⚠️</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-700 font-heading">No academic session yet</p>
            <p className="text-[11px] text-slate-400">Create an academic year before configuring classes, sections and results.</p>
          </div>
          <button onClick={() => navigate('/academic-setup?tab=academic-years')}
            className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-full shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
            🎓 Create Session
          </button>
        </div>
      </Panel>
    );
  }

  const hasChoices = allYears.length > 1;

  return (
    <Panel className="setup-session-panel p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`w-11 h-11 rounded-2xl text-white flex items-center justify-center text-xl shadow-md shrink-0 ${currentYear.is_current ? 'bg-gradient-to-br from-amber-400 to-orange-500' : 'bg-gradient-to-br from-sky-500 to-indigo-500'}`}>
          🎓
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Academic Session</p>
          <p className="text-sm font-bold text-slate-700 font-heading flex items-center gap-1.5">
            {currentYear.name}
            {currentYear.is_current && <span title="Current session">👑</span>}
          </p>
        </div>

        {hasChoices ? (
          <div className="flex items-center gap-2">
            <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider" htmlFor="setup-session">Switch</label>
            <select id="setup-session" value={currentYear.id} disabled={busy}
              onChange={async e => {
                const next = allYears.find(y => y.id === Number(e.target.value));
                if (!next) return;
                setBusy(true);
                try {
                  // Persist is_current, otherwise refresh() would restore the
                  // old session from the backend and the switch would revert.
                  await academicYears.update(next.id, { is_current: true });
                  setCurrent(next);
                  toast.success(`🎓 Session set to ${next.name}`);
                  await refresh();
                } catch (err: any) {
                  toast.error(err?.response?.data?.detail || 'Failed to switch session');
                } finally {
                  setBusy(false);
                }
              }}
              className={`${inp} !w-auto min-w-[150px]`}>
              {allYears.map(y => (
                <option key={y.id} value={y.id}>
                  {y.is_current ? '👑 ' : ''}{y.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-100">
            👑 Active session
          </span>
        )}

        <button onClick={copyPrevious} disabled={busy}
          title="Copy fee table, CAS setup, salary packages, transport/hostel fares from the previous session"
          className="px-3.5 py-2 bg-white border border-sky-200 text-sky-600 text-xs font-bold rounded-full shadow-sm hover:bg-sky-50 disabled:opacity-50 hover:-translate-y-px active:scale-95 transition-all">
          📋 Copy previous
        </button>

        <button onClick={() => navigate('/academic-setup?tab=academic-years')}
          className="px-3.5 py-2 bg-white border border-slate-200 text-slate-500 text-xs font-bold rounded-full shadow-sm hover:bg-slate-50 hover:text-slate-700 hover:-translate-y-px active:scale-95 transition-all">
          ⚙️ Manage
        </button>
      </div>
    </Panel>
  );
}

function GroupPanel({ group, tab, onSelectTab }: { group: AnyGroup; tab: AnyGroup['tabs'][number]; onSelectTab: (key: string) => void }) {
  const { data, loading, refresh } = useGroupData(group);
  const theme = groupTheme(group);

  return (
    <div className="setup-group-panel animate-fadeIn space-y-4">
      <div className="setup-section-heading">
        <div className="min-w-0">
          <p className="setup-section-kicker">Configuration</p>
          <h2 className="text-base font-bold text-slate-800 font-heading">
            {group.icon} {group.label}
          </h2>
        </div>
        <span className="setup-section-count">{group.tabs.length} sections</span>
        <Chips theme={theme} value={tab.key} onChange={onSelectTab}
          items={group.tabs.map(t => ({ key: t.key, label: `${t.icon} ${t.label}` }))} />
      </div>

      {/* The spinner is for the *first* load only. On a refresh `data` already
          holds the previous payload, so the tab stays mounted: remounting it
          here would throw away everything the user had selected (the class,
          filters, an open form...) every time any action called `refresh`. */}
      {loading && data === undefined ? <Spinner /> : (
        // Tab bodies are code-split in the registry, so a tab that has not been
        // opened yet still needs a boundary while its chunk arrives.
        <Suspense fallback={<Spinner />}>
          {tab.render(data, refresh)}
        </Suspense>
      )}
    </div>
  );
}

function groupTheme(group: AnyGroup): Theme {
  const t = (group.theme || {}) as any;
  return {
    ...THEMES.sky,
    btn: t.btn || THEMES.sky.btn,
    btnShadow: t.btnShadow || THEMES.sky.btnShadow,
    icon: t.icon || THEMES.sky.icon,
    text: t.text || THEMES.sky.text,
    softBg: t.softBg || THEMES.sky.softBg,
    softText: t.softText || THEMES.sky.softText,
  };
}

function useGroupData<T>(group: SetupGroup<T>) {
  const [data, setData] = useState<T>(undefined as unknown as T);
  const [loading, setLoading] = useState(!!group.load);

  const load = useCallback(() => {
    if (!group.load) return;
    setLoading(true);
    group.load()
      .then(setData)
      .catch(err => {
        console.error(`Failed to load ${group.label} data:`, err);
        toast.error('Failed to load: ' + (err?.response?.data?.detail || err.message || 'Unknown error'));
      })
      .finally(() => setLoading(false));
  }, [group]);

  useEffect(() => { load(); }, [load]);

  return { data, loading, refresh: load };
}
