import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSchool } from '../context/SchoolContext';

/* ------------------------------------------------------------------
   Shared "cute" design system for Staff pages (HR / Payroll / Leave)
-------------------------------------------------------------------*/

export type ThemeKey = "sky" | "amber" | "emerald" | "professional";

export interface Theme {
  key: ThemeKey;
  grad: string;
  modalGrad: string;
  bar: string;
  btn: string;
  btnShadow: string;
  icon: string;
  text: string;
  chip: string;
  chipShadow: string;
  ring: string;
  row: string;
  activeBorder: string;
  activeGlow: string;
  softBg: string;
  softText: string;
  glow: string;
  onDark: string;
}

export const THEMES: Record<ThemeKey, Theme> = {
  sky: {
    key: 'sky',
    grad: 'from-sky-400 via-indigo-500 to-violet-500',
    modalGrad: 'from-sky-500 via-indigo-500 to-violet-500',
    bar: 'from-sky-400 to-indigo-400',
    btn: 'from-sky-500 to-indigo-500',
    btnShadow: 'shadow-sky-200/50',
    icon: 'from-sky-100 to-indigo-100',
    text: 'text-sky-700',
    chip: 'bg-sky-500',
    chipShadow: 'shadow-sky-200/50',
    ring: 'focus:ring-sky-400/40 focus:border-sky-300',
    row: 'hover:bg-sky-50/50',
    activeBorder: 'border-sky-200',
    activeGlow: 'shadow-sky-100/50',
    softBg: 'bg-sky-50',
    softText: 'text-sky-600',
    glow: 'shadow-[0_10px_40px_-10px_rgba(99,102,241,0.5)]',
    onDark: 'text-sky-100',
  },
  amber: {
    key: 'amber',
    grad: 'from-amber-400 via-orange-500 to-rose-400',
    modalGrad: 'from-amber-500 via-orange-500 to-rose-500',
    bar: 'from-amber-400 to-orange-400',
    btn: 'from-amber-500 to-orange-500',
    btnShadow: 'shadow-amber-200/50',
    icon: 'from-amber-100 to-orange-100',
    text: 'text-amber-700',
    chip: 'bg-amber-500',
    chipShadow: 'shadow-amber-200/50',
    ring: 'focus:ring-amber-400/40 focus:border-amber-300',
    row: 'hover:bg-amber-50/50',
    activeBorder: 'border-amber-200',
    activeGlow: 'shadow-amber-100/50',
    softBg: 'bg-amber-50',
    softText: 'text-amber-600',
    glow: 'shadow-[0_10px_40px_-10px_rgba(245,158,11,0.45)]',
    onDark: 'text-amber-100',
  },
  emerald: {
    key: 'emerald',
    grad: 'from-emerald-400 via-teal-500 to-sky-500',
    modalGrad: 'from-emerald-500 via-teal-500 to-sky-500',
    bar: 'from-emerald-400 to-teal-400',
    btn: 'from-emerald-500 to-teal-500',
    btnShadow: 'shadow-emerald-200/50',
    icon: 'from-emerald-100 to-teal-100',
    text: 'text-emerald-700',
    chip: 'bg-emerald-500',
    chipShadow: 'shadow-emerald-200/50',
    ring: 'focus:ring-emerald-400/40 focus:border-emerald-300',
    row: 'hover:bg-emerald-50/50',
    activeBorder: 'border-emerald-200',
    activeGlow: 'shadow-emerald-100/50',
    softBg: 'bg-emerald-50',
    softText: 'text-emerald-600',
    glow: 'shadow-[0_10px_40px_-10px_rgba(16,185,129,0.45)]',
    onDark: 'text-emerald-100',
  },
  professional: {
    key: 'professional',
    grad: 'from-slate-600 via-indigo-600 to-blue-700',
    modalGrad: 'from-slate-700 via-indigo-700 to-blue-800',
    bar: 'from-slate-500 to-indigo-500',
    btn: 'from-indigo-500 to-blue-600',
    btnShadow: 'shadow-slate-200/50',
    icon: 'from-slate-100 to-indigo-100',
    text: 'text-slate-700',
    chip: 'bg-indigo-500',
    chipShadow: 'shadow-indigo-200/50',
    ring: 'focus:ring-indigo-400/40 focus:border-indigo-300',
    row: 'hover:bg-slate-50/50',
    activeBorder: 'border-slate-200',
    activeGlow: 'shadow-indigo-100/50',
    softBg: 'bg-slate-50',
    softText: 'text-slate-600',
    glow: 'shadow-[0_10px_40px_-10px_rgba(79,70,229,0.5)]',
    onDark: 'text-indigo-100',
  },
};

export const inputCls = "ui-input w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-700 placeholder:text-slate-300 bg-white focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all";

export const themeInputCls = (t: Theme) =>
  `ui-input w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-700 placeholder:text-slate-300 bg-white focus:ring-2 ${t.ring} outline-none transition-all`;

/* ---------------------------- header ---------------------------- */

export function PageHeader({ emoji, title, subtitle, badge, decor = ['🌸', '☁️', '✨'], dense }: {
  theme: Theme; emoji: string; title: string; subtitle: string;
  badge?: { emoji: string; value: number | string; label: string };
  decor?: string[]; dense?: boolean;
}) {
  // Pastel hero shared by every page - the look of the finance pages.
  const { schoolName } = useSchool();
  const isSchoolTitle = !!schoolName && title.trim().toLowerCase() === schoolName.trim().toLowerCase();
  const heading = schoolName || title;
  const eyebrow = !schoolName ? 'School ERP' : (isSchoolTitle ? 'School ERP' : title);
  return (
    <div className="ui-page-header relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-pink-200 via-violet-200 to-sky-200 p-5 shadow-[0_16px_40px_-20px_rgba(168,85,247,0.45)] ring-1 ring-white/70">
      <div className="pointer-events-none absolute -left-10 -top-16 h-44 w-44 rounded-full bg-white/50 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-16 right-10 h-48 w-48 rounded-full bg-white/40 blur-3xl" />
      {decor[0] && <span className="pointer-events-none absolute right-8 top-5 text-3xl animate-twinkle">{decor[0]}</span>}
      {decor[1] && <span className="pointer-events-none absolute right-28 top-10 text-xl opacity-70">{decor[1]}</span>}
      {decor[2] && <span className="pointer-events-none absolute bottom-4 right-16 text-2xl animate-twinkle">{decor[2]}</span>}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className={`${dense ? 'h-12 w-12 text-2xl' : 'h-14 w-14 text-3xl'} grid shrink-0 place-items-center rounded-[1.25rem] bg-white/70 shadow-md ring-2 ring-white backdrop-blur-sm transition-transform duration-200 hover:rotate-6 hover:scale-105`}>
            {emoji}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-violet-500">{eyebrow}</p>
            <h1 className={`${dense ? 'text-xl' : 'text-2xl'} font-extrabold text-slate-800 font-heading`}>{heading}</h1>
            <p className="mt-0.5 text-sm font-medium text-slate-600">{subtitle}</p>
          </div>
        </div>
        {badge && (
          <div className="flex items-center gap-2 rounded-2xl bg-white/70 px-4 py-2.5 shadow-sm ring-1 ring-white backdrop-blur-sm">
            <span className="text-2xl">{badge.emoji}</span>
            <div>
              <p className="text-xl font-extrabold leading-none text-slate-800">{badge.value}</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-violet-500">{badge.label}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------------- stats ---------------------------- */

/** Translate the old solid `tint` prop into the candy pastel card palette. */
function pastelCard(tint: string) {
  if (/rose|pink/.test(tint)) return { grad: 'from-pink-100 to-rose-50', ring: 'ring-pink-100' };
  if (/emerald|teal|green/.test(tint)) return { grad: 'from-emerald-100 to-teal-50', ring: 'ring-emerald-100' };
  if (/violet|purple|indigo/.test(tint)) return { grad: 'from-violet-100 to-indigo-50', ring: 'ring-violet-100' };
  if (/amber|orange|yellow/.test(tint)) return { grad: 'from-amber-100 to-yellow-50', ring: 'ring-amber-100' };
  if (/sky|blue/.test(tint)) return { grad: 'from-sky-100 to-blue-50', ring: 'ring-sky-100' };
  return { grad: 'from-slate-100 to-slate-50', ring: 'ring-slate-100' };
}

export function StatCard({ emoji, label, value, tint, hint, dense }: {
  theme?: Theme; emoji: string; label: string; value: number | string; tint: string; hint?: string; dense?: boolean;
}) {
  const pastel = pastelCard(tint || '');
  return (
    <div className={`ui-stat-card group relative overflow-hidden rounded-[1.6rem] bg-gradient-to-br ${pastel.grad} ${dense ? 'p-3' : 'p-4'} ring-1 ${pastel.ring} shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg`}>
      <div className="pointer-events-none absolute -right-5 -top-5 h-16 w-16 rounded-full bg-white/70 blur-xl" />
      <div className="relative flex items-center gap-3">
        <span className={`${dense ? 'h-9 w-9 text-lg' : 'h-11 w-11 text-xl'} grid shrink-0 place-items-center rounded-2xl bg-white/80 shadow-sm ring-1 ring-white transition-transform duration-200 group-hover:rotate-6 group-hover:scale-110`}>
          {emoji}
        </span>
        <div className="min-w-0">
          <p className="truncate font-heading text-base font-extrabold text-slate-800">{value}</p>
          <p className="truncate text-[11px] font-semibold text-slate-500">{label}</p>
          {hint && <p className="truncate text-[10px] font-semibold text-slate-400">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- tabs ----------------------------- */

export interface TabMeta { key: string; label: string; desc: string; emoji: string; count?: number }

export function TabCards({ tabs, active, onChange, theme, cols = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4', dense }: {
  tabs: TabMeta[]; active: string; onChange: (k: string) => void; theme: Theme; cols?: string; dense?: boolean;
}) {
  return (
    <div className={`ui-tab-cards grid ${cols} gap-3`}>
      {tabs.map(t => {
        const on = active === t.key;
        return (
          <button key={t.key} onClick={() => onChange(t.key)}
            className={`ui-tab-card relative group text-left ${dense ? 'p-3' : 'p-4'} rounded-2xl transition-all duration-200 border overflow-hidden ${
              on ? `bg-white shadow-lg ${theme.activeBorder} ${theme.activeGlow}`
                : 'bg-white/60 hover:bg-white border-transparent hover:border-slate-100 hover:shadow-md'}`}>
            {on && <div className={`absolute top-0 right-0 w-20 h-20 ${theme.softBg} rounded-full blur-2xl opacity-70`} />}
            <div className="flex items-center gap-3 relative">
              <div className={`${dense ? 'w-9 h-9 text-base' : 'w-11 h-11 text-xl'} rounded-2xl flex items-center justify-center transition-all duration-200 ${
                on ? `bg-gradient-to-br ${theme.btn} shadow-md ${theme.btnShadow} scale-110` : 'bg-slate-100 group-hover:scale-105'}`}>
                {t.emoji}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className={`text-sm font-bold truncate ${on ? theme.text : 'text-slate-600'}`}>{t.label}</p>
                  {t.count !== undefined && (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${on ? `${theme.softBg} ${theme.softText}` : 'bg-slate-100 text-slate-500'}`}>{t.count}</span>
                  )}
                </div>
                {t.desc && <p className={`text-[11px] mt-0.5 truncate ${on ? theme.softText : 'text-slate-400'}`}>{t.desc}</p>}
              </div>
            </div>
            {on && <span className={`absolute bottom-0 left-4 right-4 h-1 bg-gradient-to-r ${theme.bar} rounded-full`} />}
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------- banners ---------------------------- */

export function NoticeBar({ tone = 'amber', emoji, children }: { tone?: 'amber' | 'emerald' | 'rose' | 'sky' | 'red'; emoji: string; children: ReactNode }) {
  const tones: Record<string, string> = {
    amber: 'from-amber-50 to-orange-50 border-amber-200/70 text-amber-800',
    emerald: 'from-emerald-50 to-teal-50 border-emerald-200/70 text-emerald-800',
    rose: 'from-rose-50 to-sky-50 border-rose-200/70 text-rose-800',
    sky: 'from-sky-50 to-indigo-50 border-sky-200/70 text-sky-800',
    red: 'from-red-50 to-rose-50 border-red-200/70 text-red-800',
  };
  return (
    <div className={`ui-notice flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r ${tones[tone]} border rounded-2xl text-sm font-medium`}>
      <span className="text-base">{emoji}</span>{children}
    </div>
  );
}

/* ---------------------------- filters --------------------------- */

export function SearchInput({ value, onChange, placeholder = 'Search…' }: {
  value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div className="ui-search-input relative flex-1 min-w-[180px] w-full">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="ui-input w-full pl-9 pr-3 py-2 border border-slate-200 rounded-2xl text-sm bg-white/80 placeholder:text-slate-300 focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all" />
      {value && (
        <button onClick={() => onChange('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-rose-400 text-sm leading-none">✕</button>
      )}
    </div>
  );
}

export function Chips({ items, value, onChange, theme }: {
  items: { key: string; label: string; count?: number }[];
  value: string; onChange: (k: string) => void; theme: Theme;
}) {
  return (
    <div className="ui-chips flex flex-wrap gap-2">
      {items.map(it => {
        const on = value === it.key;
        return (
          <button key={it.key} onClick={() => onChange(it.key)}
            className={`ui-chip px-3 py-1.5 min-h-[32px] inline-flex items-center whitespace-nowrap rounded-full text-xs font-bold transition-all ${
              on ? `${theme.chip} text-white shadow-md ${theme.chipShadow}` : 'bg-white text-slate-500 hover:bg-slate-50 border border-slate-100'}`}>
            {it.label}{it.count !== undefined && ` (${it.count})`}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------- tables ---------------------------- */

export function Panel({ children, className = '', clip = true }: { children: ReactNode; className?: string; clip?: boolean }) {
  return (
    <div className={`ui-panel rounded-[2rem] bg-white/80 ring-1 ring-white shadow-sm ${clip ? 'overflow-hidden' : 'overflow-visible'} ${className}`}>{children}</div>
  );
}

export function SectionTitle({ emoji, title, sub, right }: { emoji: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="ui-section-title flex items-center justify-between flex-wrap gap-3">
      <div>
        <h2 className="text-base font-bold text-slate-800 font-heading">{emoji} {title}</h2>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Th({ children, align = 'left', dense, className = '' }: { children?: ReactNode; align?: 'left' | 'right'; dense?: boolean; className?: string }) {
  // `dense` is a prop rather than a className override: Tailwind resolves
  // conflicting utilities by stylesheet order, not by class attribute order,
  // so a caller passing `px-2` would lose to the `px-3` baked in here.
  return <th className={`${dense ? 'px-2.5 py-1.5' : 'px-3 py-2.5'} text-[11px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap ${className} ${align === 'right' ? 'text-right' : 'text-left'}`}>{children}</th>;
}

export function Tr({ theme, children, onClick, className = '' }: { theme: Theme; children: ReactNode; onClick?: () => void; className?: string }) {
  return <tr onClick={onClick} className={`${theme.row} transition-colors border-b border-slate-50 last:border-0 ${onClick ? 'cursor-pointer' : ''} ${className}`}>{children}</tr>;
}

/* ---------------------------- states ---------------------------- */

export function LoadingState({ label, theme }: { label: string; theme?: Theme }) {
  return (
    <div className="ui-loading flex flex-col items-center justify-center py-16">
      <div className={`w-12 h-12 rounded-full bg-gradient-to-r ${theme ? theme.grad : 'from-sky-400 via-indigo-400 to-rose-400'} animate-spin flex items-center justify-center`}>
        <div className="w-8 h-8 bg-white rounded-full" />
      </div>
      <p className="text-sm text-slate-400 mt-4 font-medium animate-pulse">{label}</p>
    </div>
  );
}

export function EmptyState({ emoji, title, hint, actionLabel, onAction, theme }: {
  emoji: string; title: string; hint: string; actionLabel?: string; onAction?: () => void; theme?: Theme;
}) {
  return (
    <div className="ui-empty flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="w-20 h-20 bg-gradient-to-br from-sky-100 via-indigo-100 to-rose-100 rounded-3xl flex items-center justify-center text-4xl shadow-inner mb-4 animate-fadeIn">{emoji}</div>
      <p className="text-slate-700 font-bold">{title}</p>
      <p className="text-sm text-slate-400 mt-1 max-w-xs">{hint}</p>
      {actionLabel && onAction && (
        <button onClick={onAction}
          className={`mt-4 px-4 py-2 bg-gradient-to-r ${theme ? theme.btn : 'from-sky-500 to-indigo-500'} text-white rounded-xl text-sm font-bold ${theme ? theme.btnShadow : 'shadow-sky-200/50'} shadow-lg hover:shadow-xl hover:scale-105 transition-all`}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/* ---------------------------- badges ---------------------------- */

export function StatusPill({ active }: { active: boolean }) {
  return active
    ? <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">● Active</span>
    : <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500">○ Inactive</span>;
}

export function Badge({ tone = 'slate', children }: { tone?: 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo' | 'teal'; children: ReactNode }) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-600', sky: 'bg-sky-50 text-sky-700',
    emerald: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-600', violet: 'bg-violet-50 text-violet-700',
    indigo: 'bg-indigo-50 text-indigo-700', teal: 'bg-teal-50 text-teal-700',
  };
  return <span className={`ui-badge inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${tones[tone]}`}>{children}</span>;
}

export function Money({ value, tone = 'slate', strong }: { value: number | string; tone?: 'slate' | 'emerald' | 'rose' | 'amber'; strong?: boolean }) {
  const tones: Record<string, string> = {
    slate: 'text-slate-700', emerald: 'text-emerald-600', rose: 'text-rose-600', amber: 'text-amber-600',
  };
  return <span className={`font-mono text-xs ${strong ? 'font-bold' : 'font-medium'} ${tones[tone]}`}>Rs. {Number(value || 0).toLocaleString()}</span>;
}

/* ---------------------------- actions --------------------------- */

export function AddButton({ onClick, label, theme }: { onClick: () => void; label: string; theme?: Theme }) {
  return (
    <button onClick={onClick}
      className={`ui-add-button px-4 py-2.5 bg-gradient-to-r ${theme ? theme.btn : 'from-sky-500 to-indigo-500'} text-white rounded-2xl text-sm font-bold shadow-lg ${theme ? theme.btnShadow : 'shadow-sky-200/50'} hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 flex items-center gap-2`}>
      <span className="text-base leading-none">＋</span>{label}
    </button>
  );
}

/** Row action button styles.
 *
 *  These are the shared styles for every table's edit/delete buttons, so a
 *  change here updates the whole app at once. Each button is a rounded-full
 *  pill with an emoji, a soft tinted background at rest, a gradient fill on
 *  hover, a little lift, and a wiggle/rotate on the icon for personality. */
export const ACTION_EDIT =
  'group/edit inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-sky-50 border border-sky-200 ' +
  'text-sky-600 text-[11px] font-extrabold shadow-sm shadow-sky-100/60 ' +
  'hover:bg-gradient-to-r hover:from-sky-400 hover:to-indigo-400 hover:border-transparent hover:text-white ' +
  'hover:shadow-lg hover:shadow-sky-300/50 hover:-translate-y-0.5 hover:scale-105 ' +
  'active:translate-y-0 active:scale-95 focus:outline-none focus:ring-2 focus:ring-sky-400/40 ' +
  'transition-all duration-200 select-none';
export const ACTION_DELETE =
  'group/del inline-flex items-center justify-center w-8 h-8 rounded-full bg-rose-50 border border-rose-200 ' +
  'text-rose-500 shadow-sm shadow-rose-100/60 ' +
  'hover:bg-gradient-to-br hover:from-rose-400 hover:to-pink-500 hover:border-transparent hover:text-white ' +
  'hover:shadow-lg hover:shadow-rose-300/50 hover:-translate-y-0.5 hover:scale-105 ' +
  'active:translate-y-0 active:scale-95 focus:outline-none focus:ring-2 focus:ring-rose-400/40 ' +
  'transition-all duration-200 select-none';
export const ACTION_GHOST =
  'group/ghost inline-flex items-center justify-center w-8 h-8 rounded-full bg-white border border-slate-200 ' +
  'text-slate-500 shadow-sm hover:bg-slate-50 hover:text-slate-700 hover:border-slate-300 ' +
  'hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-95 ' +
  'focus:outline-none focus:ring-2 focus:ring-slate-300/50 transition-all duration-200 select-none';

export const EditIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover/edit:-rotate-12"
    fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
  </svg>
);

export const DeleteIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover/del:rotate-12"
    fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
  </svg>
);

export function RowActions({ onEdit, onDelete, extra }: { onEdit?: () => void; onDelete?: () => void; extra?: ReactNode }) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      {extra}
      {onEdit && (
        <button onClick={onEdit} title="Edit" aria-label="Edit" className={ACTION_EDIT}>
          <EditIcon />
          <span>Edit</span>
        </button>
      )}
      {onDelete && (
        <button onClick={onDelete} title="Delete" aria-label="Delete" className={ACTION_DELETE}>
          <DeleteIcon />
        </button>
      )}
    </div>
  );
}

/* --------------------- compact card actions --------------------- *
 * Card grids have no room for RowActions' labelled "Edit" pill, so these
 * are icon-only round buttons that keep the same hover personality.   */

export const CARD_ICON_BTN =
  'inline-flex h-8 w-8 items-center justify-center rounded-full bg-white border border-slate-200 ' +
  'text-slate-500 shadow-sm hover:-translate-y-0.5 hover:shadow-md active:scale-95 ' +
  'focus:outline-none focus:ring-2 focus:ring-sky-400/40 transition-all duration-200';

export const CARD_ICON_TONES = {
  view: 'hover:bg-sky-50 hover:text-sky-600 hover:border-sky-200',
  edit: 'hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200',
  copy: 'hover:bg-amber-50 hover:text-amber-600 hover:border-amber-200',
  delete: 'hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200',
} as const;

export type CardIconTone = keyof typeof CARD_ICON_TONES;

export function CardIconBtn({ tone = 'view', onClick, title, children }: {
  tone?: CardIconTone; onClick: () => void; title: string; children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} title={title} aria-label={title}
      className={`${CARD_ICON_BTN} ${CARD_ICON_TONES[tone]}`}>
      {children}
    </button>
  );
}

const svgCls = 'h-4 w-4 shrink-0';

export const IconView = () => (
  <svg className={svgCls} fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178a1.012 1.012 0 010 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0Z" />
  </svg>
);

export const IconEdit = () => (
  <svg className={svgCls} fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
  </svg>
);

export const IconDuplicate = () => (
  <svg className={svgCls} fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" />
  </svg>
);

export const IconTrash = () => (
  <svg className={svgCls} fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
  </svg>
);

/* ---------------------------- fields ---------------------------- */

export function Field({ label, children, required, hint, dense }: { label: string; children: ReactNode; required?: boolean; hint?: string; dense?: boolean }) {
  return (
    <div className="ui-field">
      <label className={`block font-semibold text-slate-600 ${dense ? 'text-[11px] mb-1' : 'text-[13px] mb-1.5'}`}>
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
      {hint && <p className="text-[10px] text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

export function ToggleRow({ checked, onChange, title, sub }: { checked: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <label className="ui-toggle-row flex items-center gap-3 cursor-pointer p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 transition-colors">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="w-4 h-4 accent-emerald-500" />
      <div>
        <p className="text-sm font-semibold text-slate-700">{title}</p>
        {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
      </div>
    </label>
  );
}

export function GroupLabel({ emoji, children }: { emoji: string; children: ReactNode }) {
  // A <div>, not a <p>: callers pass arbitrary ReactNode children, including
  // other <p> elements, which would nest paragraphs and break DOM validation.
  return (
    <div className="ui-group-label text-[11px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
      <span>{emoji}</span>{children}
    </div>
  );
}

/* ---------------------------- modal ----------------------------- */

const MODAL_WIDTH: Record<string, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  full: 'max-w-7xl',
};

export function Modal({ title, subtitle, emoji, onClose, children, footer, wide, size, bodyClassName, theme }: {
  title: string; subtitle?: string; emoji: string; onClose: () => void;
  children: ReactNode; footer?: ReactNode; wide?: boolean; theme?: Theme;
  /** Explicit width. Overrides `wide`. Use `xl`/`full` for long multi-column forms,
   *  where `wide` (max-w-3xl) squeezes 4-column grids. */
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  /** Extra classes on the scrollable body, e.g. to trim padding on a dense form. */
  bodyClassName?: string;
}) {
const width = size ? MODAL_WIDTH[size] : (wide ? 'max-w-3xl' : 'max-w-lg');
  return createPortal(
    <div className="ui-modal-backdrop fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-fadeIn" onClick={onClose}>
      {/* One recipe for every dialog in the app: gradient header on a white
          card, soft ring instead of a hard shadow, and a tinted footer bar.
          The ring matters - `shadow-2xl` alone reads flat once the dialog is
          over a coloured page, while a ring plus a wide soft shadow gives the
          card an edge against whatever is behind it. */}
      <div className={`ui-modal-panel w-full ${width} max-h-[92vh] flex flex-col overflow-hidden rounded-[28px] bg-white ring-1 ring-slate-900/5 shadow-[0_32px_70px_-28px_rgba(15,23,42,0.45)]`} onClick={e => e.stopPropagation()}>
        <div className={`ui-modal-header relative shrink-0 overflow-hidden bg-gradient-to-r ${theme ? theme.modalGrad : 'from-sky-500 via-indigo-500 to-violet-500'} ${bodyClassName ? 'px-4 py-3' : 'px-6 py-5'}`}>
          <div className="absolute -top-10 -right-8 h-32 w-32 rounded-full bg-white/15 blur-2xl" />
          <div className="absolute -bottom-12 left-12 h-24 w-24 rounded-full bg-white/10 blur-xl" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/40 bg-white/20 text-2xl backdrop-blur-sm">
                {emoji}
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-heading text-lg font-extrabold text-white">{title}</h2>
                {subtitle && <p className="mt-0.5 truncate text-xs font-medium text-white/80">{subtitle}</p>}
              </div>
            </div>
            <button onClick={onClose} aria-label="Close"
              className="ui-modal-close inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xl leading-none text-white/70 transition-colors hover:bg-white/20 hover:text-white">
              &times;
            </button>
          </div>
        </div>
        <div className={`flex-1 overflow-y-auto ${bodyClassName ?? 'p-6'}`}>{children}</div>
        {footer && (
          <div className={`ui-modal-footer shrink-0 border-t border-slate-100 bg-gradient-to-r from-slate-50 to-sky-50/70 ${bodyClassName ? 'px-4 py-2.5' : 'px-6 py-3.5'}`}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function ModalFooter({ onCancel, onSubmit, saving, submitLabel = 'Save', theme }: {
  onCancel: () => void; onSubmit: () => void; saving?: boolean; submitLabel?: string; theme?: Theme;
}) {
  return (
    <div className="flex justify-end gap-2">
      <button onClick={onCancel}
        className="ui-modal-cancel rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700">
        Cancel
      </button>
      <button onClick={onSubmit} disabled={saving}
        className={`ui-modal-submit rounded-full bg-gradient-to-r ${theme ? theme.btn : 'from-sky-500 to-indigo-500'} px-5 py-2 text-sm font-extrabold text-white shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-95 disabled:opacity-50 ${theme ? theme.btnShadow : 'shadow-sky-200/60'}`}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </div>
  );
}
