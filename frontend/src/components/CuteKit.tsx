import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Theme } from './CuteUI';

/* ------------------------------------------------------------------
   Cute, icon-first kit.

   Same playfulness as the chalk look, but carried by lucide icons
   instead of emoji, and with solid edges - no dashed borders, no
   squiggles. Everything pastel is a *fill*; every outline is solid, so
   the softness comes from colour and radius rather than from texture.

   Each piece mirrors the CuteUI signature it replaces, so a page can
   swap `Panel` -> `CutePanel` without touching its props.
------------------------------------------------------------------- */

/** Any lucide icon component. */
export type IconType = LucideIcon;

/** A CuteUI theme re-painted in pastel, for the parts that take a theme. */
export const cuteTheme: Theme = {
  key: 'sky',
  grad: 'from-sky-300 via-indigo-300 to-violet-300',
  modalGrad: 'from-sky-300 via-indigo-300 to-violet-300',
  bar: 'from-sky-300 to-indigo-300',
  btn: 'from-sky-400 to-indigo-400',
  btnShadow: 'shadow-sky-200/60',
  icon: 'from-sky-100 to-violet-100',
  text: 'text-indigo-600',
  chip: 'bg-indigo-300',
  chipShadow: 'shadow-indigo-200/60',
  ring: 'focus:ring-sky-300/40 focus:border-sky-300',
  row: 'hover:bg-sky-50/70',
  activeBorder: 'border-sky-200',
  activeGlow: 'shadow-sky-100/80',
  softBg: 'bg-sky-50',
  softText: 'text-sky-600',
  glow: 'shadow-[0_10px_40px_-18px_rgba(99,102,241,0.6)]',
  onDark: 'text-white/80',
};

/* ------------------------- pastel tones -------------------------- */

export type CuteTone = 'sky' | 'violet' | 'emerald' | 'amber' | 'rose' | 'slate';

interface ToneSkin { card: string; icon: string; ink: string }

const TONES: Record<CuteTone, ToneSkin> = {
  sky: { card: 'bg-sky-50/90 border-sky-100', icon: 'from-sky-100 to-sky-200/70', ink: 'text-sky-600' },
  violet: { card: 'bg-violet-50/90 border-violet-100', icon: 'from-violet-100 to-fuchsia-100', ink: 'text-violet-600' },
  emerald: { card: 'bg-emerald-50/90 border-emerald-100', icon: 'from-emerald-100 to-teal-100', ink: 'text-emerald-600' },
  amber: { card: 'bg-amber-50/90 border-amber-100', icon: 'from-amber-100 to-orange-100', ink: 'text-amber-600' },
  rose: { card: 'bg-rose-50/90 border-rose-100', icon: 'from-rose-100 to-pink-100', ink: 'text-rose-500' },
  slate: { card: 'bg-slate-50/90 border-slate-200', icon: 'from-slate-100 to-slate-200', ink: 'text-slate-500' },
};

/** An icon sitting in a soft gradient tile. */
export function CuteIconTile({ icon: Icon, tone = 'sky', size = 'md', className = '' }: {
  icon: IconType; tone?: CuteTone;
  size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string;
}) {
  const skin = TONES[tone];
  const box = { sm: 'h-8 w-8 rounded-xl', md: 'h-10 w-10 rounded-2xl', lg: 'h-12 w-12 rounded-2xl', xl: 'h-16 w-16 rounded-3xl' }[size];
  const glyph = { sm: 'h-3.5 w-3.5', md: 'h-4.5 w-4.5', lg: 'h-5 w-5', xl: 'h-7 w-7' }[size];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center border border-white bg-gradient-to-br ${skin.icon} ${box} shadow-sm ${className}`}>
      <Icon className={`${glyph} ${skin.ink}`} strokeWidth={2.2} />
    </span>
  );
}

/* ----------------------------- buttons --------------------------- */

/** Soft pill, dashed-free, with a pastel fill on hover. */
export const cuteGhostBtn =
  'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 '
  + 'text-[11px] font-extrabold text-slate-500 shadow-sm transition-all duration-200 select-none '
  + 'hover:-translate-y-0.5 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-600 '
  + 'hover:shadow-md active:translate-y-0 active:scale-95 disabled:opacity-50';

/** Primary pill. Gradient stops stay at 400 so white labels keep their contrast. */
export const cuteBtn =
  'inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 px-4 py-2 '
  + 'text-xs font-extrabold text-white shadow-lg shadow-sky-200/60 transition-all duration-200 '
  + 'hover:-translate-y-0.5 hover:shadow-xl hover:shadow-sky-200 active:translate-y-0 active:scale-95 '
  + 'disabled:opacity-60 disabled:hover:translate-y-0';

/** The second CTA on a screen, when one is needed beside the primary. */
export const cuteBtnAlt =
  'inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 px-4 py-2 '
  + 'text-xs font-extrabold text-white shadow-lg shadow-violet-200/60 transition-all duration-200 '
  + 'hover:-translate-y-0.5 hover:shadow-xl hover:shadow-violet-200 active:translate-y-0 active:scale-95 '
  + 'disabled:opacity-60 disabled:hover:translate-y-0';

export function CuteAddButton({ icon: Icon, onClick, label }: {
  onClick: () => void; label: string; icon: IconType; theme?: Theme;
}) {
  return (
    <button onClick={onClick} className={cuteBtn}>
      <Icon className="h-3.5 w-3.5" strokeWidth={2.6} />{label}
    </button>
  );
}

/* ---------------------------- surfaces --------------------------- */

/** A soft rounded card - the page's one container treatment. */
export function CutePanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-white/90 bg-white/85 p-4 shadow-[0_10px_30px_-18px_rgba(56,189,248,0.55)] backdrop-blur-md sm:p-5 ${className}`}>
      {children}
    </div>
  );
}

/** Panel heading: icon tile, title, and a count chip on the right. */
export function CuteTitle({ icon: Icon, title, sub, right, tone = 'sky' }: {
  icon: IconType; title: string; sub?: string; right?: ReactNode; tone?: CuteTone;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <CuteIconTile icon={Icon} tone={tone} />
        <div className="min-w-0">
          <h2 className="truncate font-heading text-base font-extrabold text-slate-700">{title}</h2>
          {sub && <p className="mt-0.5 truncate text-xs text-slate-400">{sub}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

/** Soft gradient hero, with the icon on a white tile. */
export function CuteHeader({ icon: Icon, title, subtitle, badge, children }: {
  icon: IconType; title: string; subtitle: string;
  badge?: { icon: IconType; value: number | string; label: string; tone?: CuteTone };
  children?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-r from-sky-400 via-indigo-400 to-violet-400 p-5 shadow-[0_18px_40px_-20px_rgba(99,102,241,0.85)] sm:p-6">
      <div className="absolute -top-16 -right-12 h-52 w-52 rounded-full bg-white/15 blur-2xl" />
      <div className="absolute -bottom-20 left-20 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl border border-white/40 bg-white/25 text-white backdrop-blur-sm">
            <Icon className="h-8 w-8" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-2xl font-extrabold text-white">{title}</h1>
            <p className="mt-0.5 max-w-xl text-sm font-medium text-white/85">{subtitle}</p>
          </div>
        </div>
        {badge && (
          <div className="flex items-center gap-3 rounded-3xl border border-white/30 bg-white/20 px-5 py-3 backdrop-blur-md">
            <CuteIconTile icon={badge.icon} tone={badge.tone || 'emerald'} size="md" />
            <div>
              <p className="font-heading text-xl font-extrabold leading-none text-white">{badge.value}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-white/80">{badge.label}</p>
            </div>
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

/** One figure on its own pastel, with the icon doing the labelling work. */
export function CuteStat({ icon: Icon, label, value, hint, tone = 'sky' }: {
  icon: IconType; label: string; value: number | string; hint?: string; tone?: CuteTone;
}) {
  const skin = TONES[tone];
  return (
    <div className={`group relative overflow-hidden rounded-3xl border ${skin.card} p-3.5 shadow-[0_8px_24px_-18px_rgba(56,189,248,0.6)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_14px_30px_-18px_rgba(56,189,248,0.8)]`}>
      <div className="flex items-center gap-3">
        <CuteIconTile icon={Icon} tone={tone} className="transition-transform duration-200 group-hover:scale-110" />
        <div className="min-w-0">
          <p className={`truncate font-heading text-lg font-extrabold leading-none ${skin.ink}`}>{value}</p>
          <p className="mt-1 truncate text-[11px] font-semibold text-slate-500">{label}</p>
          {hint && <p className="truncate text-[10px] text-slate-400">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

/** Tabs as icon cards - the icon is the anchor, the count is the badge. */
export interface CuteTabMeta { key: string; label: string; desc?: string; icon: IconType; count?: number }

export function CuteTabs({ tabs, active, onChange, cols = 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7' }: {
  tabs: CuteTabMeta[]; active: string; onChange: (k: string) => void; theme?: Theme; cols?: string;
}) {
  return (
    <div className={`grid ${cols} gap-2.5`}>
      {tabs.map(t => {
        const on = active === t.key;
        const Icon = t.icon;
        return (
          <button key={t.key} onClick={() => onChange(t.key)}
            className={`group relative flex items-center gap-2.5 overflow-hidden rounded-2xl border p-3 text-left transition-all duration-200 ${
              on
                ? 'border-sky-200 bg-gradient-to-br from-sky-50 to-indigo-50 shadow-[0_10px_24px_-16px_rgba(56,189,248,0.95)]'
                : 'border-slate-100 bg-white/80 hover:-translate-y-0.5 hover:border-sky-200 hover:bg-sky-50/60 hover:shadow-md'}`}>
            <CuteIconTile icon={Icon} tone={on ? 'sky' : 'slate'} size="sm"
              className={on ? 'shadow-md' : 'group-hover:scale-105'} />
            <div className="min-w-0 flex-1">
              <p className={`truncate text-[12px] font-extrabold ${on ? 'text-sky-700' : 'text-slate-600'}`}>{t.label}</p>
              {t.desc && <p className={`truncate text-[10px] ${on ? 'text-sky-500' : 'text-slate-400'}`}>{t.desc}</p>}
            </div>
            {t.count !== undefined && (
              <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                on ? 'bg-white text-sky-600' : 'bg-slate-100 text-slate-500'}`}>
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------- notices ---------------------------- */

const NOTICE_TONES: Record<string, { bar: string; icon: string; ink: string }> = {
  amber: { bar: 'bg-amber-50/90 border-amber-100', icon: 'text-amber-500', ink: 'text-amber-800' },
  emerald: { bar: 'bg-emerald-50/90 border-emerald-100', icon: 'text-emerald-500', ink: 'text-emerald-800' },
  rose: { bar: 'bg-rose-50/90 border-rose-100', icon: 'text-rose-500', ink: 'text-rose-700' },
  sky: { bar: 'bg-sky-50/90 border-sky-100', icon: 'text-sky-500', ink: 'text-sky-800' },
};

export function CuteNotice({ tone = 'amber', icon: Icon, children }: {
  tone?: 'amber' | 'emerald' | 'rose' | 'sky'; icon: IconType; children: ReactNode;
}) {
  const t = NOTICE_TONES[tone];
  return (
    <div className={`flex flex-wrap items-center gap-2.5 rounded-2xl border ${t.bar} px-4 py-2.5 text-sm font-medium ${t.ink}`}>
      <Icon className={`h-4 w-4 shrink-0 ${t.icon}`} strokeWidth={2.4} />
      <span>{children}</span>
    </div>
  );
}

/* ---------------------------- filters ---------------------------- */

export function CuteSearch({ value, onChange, placeholder = 'Search…' }: {
  value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div className="relative min-w-[180px] max-w-xs flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" strokeWidth={2.4} />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full rounded-2xl border border-slate-200 bg-white/90 py-2 pl-9 pr-3 text-sm text-slate-700 outline-none transition-all duration-200 placeholder:text-slate-300 focus:border-sky-300 focus:ring-4 focus:ring-sky-200/40" />
      {value && (
        <button onClick={() => onChange('')} aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 transition-colors hover:text-rose-400">
          <X className="h-3.5 w-3.5" strokeWidth={2.6} />
        </button>
      )}
    </div>
  );
}

export function CuteChips({ items, value, onChange }: {
  items: { key: string; label: string; icon?: IconType; count?: number }[];
  value: string; onChange: (k: string) => void; theme?: Theme;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(it => {
        const on = value === it.key;
        const Icon = it.icon;
        return (
          <button key={it.key} onClick={() => onChange(it.key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold transition-all duration-200 ${
              on
                ? 'bg-gradient-to-r from-sky-400 to-indigo-400 text-white shadow-md shadow-sky-200/70'
                : 'border border-slate-200 bg-white/90 text-slate-500 hover:-translate-y-0.5 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-600'}`}>
            {Icon && <Icon className="h-3.5 w-3.5" strokeWidth={2.4} />}
            {it.label}{it.count !== undefined && ` (${it.count})`}
          </button>
        );
      })}
    </div>
  );
}

/* ----------------------------- modal ----------------------------- */

const MODAL_WIDTH: Record<string, string> = {
  sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-3xl', xl: 'max-w-5xl', full: 'max-w-7xl',
};

/** CuteModal - self-contained so the shared CuteUI `Modal` stays untouched. */
export function CuteModal({ icon: Icon, title, subtitle, onClose, children, footer, size = 'md' }: {
  icon: IconType; title: string; subtitle?: string; onClose: () => void;
  children: ReactNode; footer?: ReactNode; size?: keyof typeof MODAL_WIDTH;
}) {
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div className={`flex max-h-[92vh] w-full ${MODAL_WIDTH[size]} flex-col overflow-hidden rounded-[28px] bg-white ring-1 ring-slate-900/5 shadow-[0_32px_70px_-28px_rgba(15,23,42,0.45)]`} onClick={e => e.stopPropagation()}>
        <div className="relative flex shrink-0 items-center justify-between overflow-hidden bg-gradient-to-r from-sky-400 via-indigo-400 to-violet-400 px-6 py-5">
          <div className="absolute -top-10 -right-8 h-32 w-32 rounded-full bg-white/15 blur-2xl" />
          <div className="absolute -bottom-12 left-12 h-24 w-24 rounded-full bg-white/10 blur-xl" />
          <div className="relative z-10 flex min-w-0 items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/40 bg-white/25 text-white backdrop-blur-sm">
              <Icon className="h-5 w-5" strokeWidth={2.1} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-heading text-lg font-extrabold text-white">{title}</h2>
              {subtitle && <p className="truncate text-xs font-medium text-white/85">{subtitle}</p>}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/20 hover:text-white">
            <X className="h-4 w-4" strokeWidth={2.6} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-slate-100 bg-gradient-to-r from-slate-50 to-sky-50/70 px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function CuteModalFooter({ onCancel, onSubmit, saving, submitLabel = 'Save' }: {
  onCancel: () => void; onSubmit: () => void; saving?: boolean; submitLabel?: string;
}) {
  return (
    <div className="flex justify-end gap-2">
      <button onClick={onCancel} disabled={saving}
        className={cuteGhostBtn + ' px-4 py-2 text-xs'}>
        Cancel
      </button>
      <button onClick={onSubmit} disabled={saving} className={cuteBtn}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </div>
  );
}

/* ----------------------------- states ---------------------------- */

export function CuteEmpty({ icon: Icon, title, hint, actionLabel, onAction }: {
  icon: IconType; title: string; hint: string; actionLabel?: string; onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center animate-fadeIn">
      <CuteIconTile icon={Icon} tone="sky" size="xl" className="mb-3 opacity-90" />
      <p className="font-bold text-slate-700">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-slate-400">{hint}</p>
      {actionLabel && onAction && (
        <button onClick={onAction} className={`${cuteBtn} mt-4`}>{actionLabel}</button>
      )}
    </div>
  );
}

export function CuteLoading({ label }: { label: string; theme?: Theme }) {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="h-12 w-12 animate-spin rounded-full bg-gradient-to-r from-sky-300 via-indigo-300 to-violet-300">
        <div className="m-2 h-8 w-8 rounded-full bg-white" />
      </div>
      <p className="mt-4 animate-pulse text-sm font-medium text-slate-400">{label}</p>
    </div>
  );
}

/* ----------------------------- fields ---------------------------- */

/** A soft inset well for a group of fields. */
export function CuteWell({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-slate-100 bg-slate-50/70 p-4 ${className}`}>{children}</div>
  );
}

export function CuteField({ label, children, required, hint }: {
  label: string; children: ReactNode; required?: boolean; hint?: string;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-[13px] font-semibold text-slate-600">
        {label}{required && <span className="ml-0.5 text-rose-400">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-[10px] text-slate-400">{hint}</p>}
    </div>
  );
}

export const cuteInput =
  'w-full rounded-2xl border border-slate-200 bg-white/90 px-3 py-2.5 text-sm text-slate-700 '
  + 'placeholder:text-slate-300 outline-none transition-all duration-200 '
  + 'focus:border-sky-300 focus:ring-4 focus:ring-sky-200/40';

/** Small all-caps label that introduces a block of fields. */
export function CuteGroupLabel({ icon: Icon, children }: { icon: IconType; children: ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
      <Icon className="h-3.5 w-3.5 text-sky-400" strokeWidth={2.4} />
      {children}
    </p>
  );
}
