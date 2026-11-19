import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { TabMeta, Theme } from './CuteUI';

/* ------------------------------------------------------------------
   Chalk-pastel kit.

   The shared CuteUI pieces are built around saturated gradients, which
   is right for most of the app. The payroll pages went soft instead:
   matte pastel fills, dashed edges and wide low shadows - chalk on a
   board rather than a filled plastic chip.

   Everything here mirrors the CuteUI signature it replaces, so a page
   can swap `Panel` -> `ChalkCard` without touching its props. The paint
   lives in `index.css` under the same `chalk-` prefix.
------------------------------------------------------------------- */

/** A CuteUI theme re-painted in pastel, for the parts that take a theme. */
export const chalkTheme: Theme = {
  key: 'sky',
  grad: 'from-sky-100 via-violet-100 to-rose-100',
  modalGrad: 'from-sky-200 via-violet-200 to-rose-200',
  bar: 'from-sky-200 to-violet-200',
  // -500/-600 rather than -300: a 300-weight pastel is pretty but white text
  // on it lands around 2:1, which is unreadable for a 12px label.
  btn: 'from-emerald-500 to-sky-600',
  btnShadow: 'shadow-sky-200/50',
  icon: 'from-violet-100 to-rose-100',
  text: 'text-violet-700',
  chip: 'bg-violet-400',
  chipShadow: 'shadow-violet-200/60',
  ring: 'focus:ring-violet-300/50 focus:border-violet-300',
  row: 'hover:bg-violet-50/50',
  activeBorder: 'border-violet-200',
  activeGlow: 'shadow-violet-100/70',
  softBg: 'bg-violet-50',
  softText: 'text-violet-600',
  glow: 'shadow-[0_10px_40px_-18px_rgba(139,92,246,0.55)]',
  onDark: 'text-slate-500',
};

/* ---------------------------- inputs ----------------------------- */

export const chalkInp =
  'w-full rounded-2xl border border-violet-200/70 bg-white/85 px-3 py-2.5 text-sm text-slate-700 '
  + 'placeholder:text-slate-300 outline-none transition-all duration-200 '
  + 'focus:border-violet-300 focus:ring-4 focus:ring-violet-200/40';

/** Secondary pill button - dashed edge, fills with pastel on hover. */
export const chalkBtn =
  'inline-flex items-center gap-1.5 rounded-full border border-dashed border-violet-200 bg-white/80 '
  + 'px-3.5 py-1.5 text-[11px] font-extrabold text-slate-500 transition-all duration-200 select-none '
  + 'hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 '
  + 'hover:shadow-[0_10px_20px_-14px_rgba(139,92,246,0.95)] active:translate-y-0 active:scale-95 '
  + 'disabled:opacity-50';

/** Primary pill button - a soft gradient, kept deep enough for white text. */
export const chalkBtnSolid =
  'inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-sky-600 '
  + 'px-5 py-2.5 text-xs font-extrabold text-white transition-all duration-200 '
  + 'shadow-[0_12px_24px_-12px_rgba(56,189,248,0.95)] '
  + 'hover:-translate-y-0.5 hover:shadow-[0_16px_28px_-12px_rgba(56,189,248,1)] '
  + 'active:translate-y-0 active:scale-95 disabled:opacity-60 disabled:hover:translate-y-0';

/**
 * The same primary pill in another colour.
 *
 * A second button next to a primary one has to read as the same control in a
 * different role, so the height, padding and motion are identical here.
 *
 * Written out in full rather than built from a `from-${tone}` template on
 * purpose: Tailwind scans the source for complete class names, so a class that
 * only exists after interpolation is never generated and the button ships with
 * no background at all.
 */
export const chalkBtnAmber =
  'inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 '
  + 'px-5 py-2.5 text-xs font-extrabold text-white transition-all duration-200 '
  + 'shadow-[0_12px_24px_-12px_rgba(245,158,11,0.95)] '
  + 'hover:-translate-y-0.5 hover:shadow-[0_16px_28px_-12px_rgba(245,158,11,1)] '
  + 'active:translate-y-0 active:scale-95 disabled:opacity-60 disabled:hover:translate-y-0';

/** Destructive - a dashed rose chip that matches every other chip on the page. */
export const chalkBtnDanger =
  'inline-flex items-center gap-1.5 rounded-full border border-dashed border-rose-300 bg-rose-50/80 '
  + 'px-3.5 py-1.5 text-[11px] font-extrabold text-rose-600 transition-all duration-200 '
  + 'hover:-translate-y-0.5 hover:border-rose-400 hover:bg-rose-50 active:translate-y-0 active:scale-95 '
  + 'disabled:opacity-40';

/* ---------------------------- surfaces --------------------------- */

/** A sheet of paper to write a section on. */
export function ChalkCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`chalk-card p-4 sm:p-5 ${className}`}>{children}</div>;
}

/** Section heading with a pastel emoji tile and a hand-drawn squiggle under it. */
export function ChalkTitle({ emoji, title, sub, right }: {
  emoji: string; title: string; sub?: string; right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-heading text-base font-extrabold text-slate-700">
          <span className="mr-1.5 inline-flex h-7 w-7 -translate-y-0.5 items-center justify-center rounded-xl border border-white bg-gradient-to-br from-violet-100 to-rose-100 text-sm shadow-sm">
            {emoji}
          </span>
          {title}
          <span className="chalk-underline ml-1 block h-2 w-24" />
        </h2>
        {sub && <p className="mt-1.5 text-xs text-slate-400">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

/** The pastel hero banner. */
export function ChalkHeader({ emoji, title, subtitle, badge, dense }: {
  theme?: Theme; emoji: string; title: string; subtitle: string;
  badge?: { emoji: string; value: number | string; label: string };
  decor?: string[]; dense?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden rounded-[2rem] border border-white/80 bg-gradient-to-br from-sky-100/90 via-violet-100/90 to-rose-100/90 shadow-[0_18px_40px_-28px_rgba(139,92,246,0.95)] ${dense ? 'p-4' : 'px-5 py-5 sm:px-6'}`}>
      <div className="absolute -top-16 -right-12 h-52 w-52 rounded-full bg-white/50 blur-2xl" />
      <div className="absolute -bottom-20 left-16 h-44 w-44 rounded-full bg-amber-100/70 blur-2xl" />
      <div className="absolute right-7 top-4 animate-twinkle text-2xl opacity-60">✨</div>
      <div className="absolute bottom-3 right-28 text-lg opacity-50">💫</div>
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className={`flex items-center justify-center rounded-[1.4rem] border border-white/90 bg-white/70 shadow-[0_10px_24px_-14px_rgba(139,92,246,0.95)] backdrop-blur-sm ${dense ? 'h-11 w-11 text-2xl' : 'h-16 w-16 text-4xl'}`}>
            {emoji}
          </div>
          <div className="min-w-0">
            <h1 className={`font-heading font-extrabold text-slate-700 ${dense ? 'text-xl' : 'text-2xl'}`}>
              {title} <span className="text-base">🌸</span>
            </h1>
            <p className="mt-0.5 max-w-xl text-sm font-medium text-slate-500">{subtitle}</p>
          </div>
        </div>
        {badge && (
          <div className="flex items-center gap-2 rounded-[1.4rem] border border-dashed border-white bg-white/70 px-4 py-2.5 backdrop-blur-sm">
            <span className="text-2xl">{badge.emoji}</span>
            <div>
              <p className="font-heading text-xl font-extrabold leading-none text-violet-700">{badge.value}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{badge.label}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------------- stats ----------------------------- */

/** The CuteUI `tint` names, mapped to the pastel card they should wear. */
const TINTS: Record<string, { card: string; ink: string }> = {
  'bg-sky-400': { card: 'border-sky-200/80 bg-sky-50/80', ink: 'text-sky-600' },
  'bg-violet-400': { card: 'border-violet-200/80 bg-violet-50/80', ink: 'text-violet-600' },
  'bg-rose-400': { card: 'border-rose-200/80 bg-rose-50/70', ink: 'text-rose-500' },
  'bg-amber-400': { card: 'border-amber-200/80 bg-amber-50/80', ink: 'text-amber-600' },
  'bg-orange-400': { card: 'border-orange-200/80 bg-orange-50/80', ink: 'text-orange-600' },
  'bg-emerald-400': { card: 'border-emerald-200/80 bg-emerald-50/80', ink: 'text-emerald-600' },
  'bg-teal-400': { card: 'border-teal-200/80 bg-teal-50/80', ink: 'text-teal-600' },
  'bg-indigo-400': { card: 'border-indigo-200/80 bg-indigo-50/80', ink: 'text-indigo-600' },
  'bg-slate-400': { card: 'border-slate-200 bg-slate-50/80', ink: 'text-slate-500' },
};
const FALLBACK_TINT = { card: 'border-violet-200/80 bg-violet-50/80', ink: 'text-violet-600' };

export function ChalkStat({ emoji, label, value, tint, hint, dense }: {
  theme?: Theme; emoji: string; label: string; value: number | string;
  tint?: string; hint?: string; dense?: boolean;
}) {
  const t = (tint && TINTS[tint]) || FALLBACK_TINT;
  return (
    <div className={`group relative overflow-hidden rounded-[1.4rem] border ${t.card} shadow-[0_10px_26px_-22px_rgba(129,116,178,0.95)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_16px_30px_-20px_rgba(129,116,178,1)] ${dense ? 'p-2.5' : 'p-3.5'}`}>
      <div className="flex items-center gap-2.5">
        <span className={`flex items-center justify-center rounded-2xl border border-white/90 bg-white/70 shadow-sm transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110 ${dense ? 'h-8 w-8 text-base' : 'h-9 w-9 text-lg'}`}>
          {emoji}
        </span>
        <div className="min-w-0">
          <p className={`font-heading font-extrabold leading-none ${t.ink} ${dense ? 'text-base' : 'text-lg'}`}>{value}</p>
          <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">{label}</p>
          {hint && <p className="truncate text-[10px] text-slate-400">{hint}</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------- banners ---------------------------- */

const NOTICE_TONES: Record<string, string> = {
  amber: 'from-amber-50 to-orange-50 border-dashed border-amber-300 text-amber-800',
  emerald: 'from-emerald-50 to-teal-50 border-dashed border-emerald-300 text-emerald-800',
  rose: 'from-rose-50 to-pink-50 border-dashed border-rose-300 text-rose-700',
  sky: 'from-sky-50 to-violet-50 border-dashed border-sky-300 text-sky-800',
};

export function ChalkNotice({ tone = 'amber', emoji, children }: {
  tone?: 'amber' | 'emerald' | 'rose' | 'sky'; emoji: string; children: ReactNode;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-[1.5rem] border bg-gradient-to-r px-4 py-2.5 text-sm font-medium ${NOTICE_TONES[tone]}`}>
      <span className="text-base">{emoji}</span>{children}
    </div>
  );
}

/* ---------------------------- filters ---------------------------- */

export function ChalkSearch({ value, onChange, placeholder = 'Search…' }: {
  value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div className="relative min-w-[180px] max-w-xs flex-1">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-300">🔍</span>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className={`${chalkInp} pl-9`} />
      {value && (
        <button onClick={() => onChange('')}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs leading-none text-slate-300 transition-colors hover:text-rose-400">
          ✕
        </button>
      )}
    </div>
  );
}

export function ChalkChips({ items, value, onChange, theme }: {
  items: { key: string; label: string; count?: number }[];
  value: string; onChange: (k: string) => void; theme?: Theme;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(it => {
        const on = value === it.key;
        return (
          <button key={it.key} onClick={() => onChange(it.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all duration-200 ${
              on
                ? 'bg-violet-300 text-white shadow-[0_10px_18px_-12px_rgba(139,92,246,0.95)]'
                : 'border border-dashed border-violet-200 bg-white/80 text-slate-500 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700'}`}>
            {it.label}{it.count !== undefined && ` (${it.count})`}
          </button>
        );
      })}
    </div>
  );
}

/** The pastel stand-in for CuteUI's `TabCards`. */
export function ChalkTabs({ tabs, active, onChange, cols = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4', dense }: {
  tabs: TabMeta[]; active: string; onChange: (k: string) => void;
  theme?: Theme; cols?: string; dense?: boolean;
}) {
  return (
    <div className={`grid ${cols} gap-3`}>
      {tabs.map(t => {
        const on = active === t.key;
        return (
          <button key={t.key} onClick={() => onChange(t.key)}
            className={`group relative overflow-hidden rounded-[1.5rem] border text-left transition-all duration-200 ${dense ? 'p-3' : 'p-4'} ${
              on
                ? 'border-violet-300 bg-gradient-to-br from-violet-50/90 to-sky-50/80 shadow-[0_14px_30px_-20px_rgba(139,92,246,0.95)]'
                : 'border-dashed border-violet-200 bg-white/70 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50/50'}`}>
            {on && <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/60 blur-xl" />}
            <div className="relative flex items-center gap-3">
              <span className={`flex items-center justify-center rounded-2xl border transition-all duration-200 ${
                dense ? 'h-9 w-9 text-base' : 'h-11 w-11 text-xl'
              } ${on
                ? 'border-white bg-gradient-to-br from-violet-100 to-rose-100 shadow-sm group-hover:-rotate-6'
                : 'border-violet-100 bg-violet-50/70'}`}>
                {t.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className={`truncate text-sm font-bold ${on ? 'text-violet-700' : 'text-slate-600'}`}>{t.label}</p>
                  {t.count !== undefined && (
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${on ? 'bg-white/80 text-violet-600' : 'bg-violet-50 text-slate-500'}`}>
                      {t.count}
                    </span>
                  )}
                </div>
                {t.desc && <p className={`mt-0.5 truncate text-[11px] ${on ? 'text-violet-500' : 'text-slate-400'}`}>{t.desc}</p>}
              </div>
            </div>
            {on && <span className="absolute bottom-0 left-4 right-4 h-1 rounded-full bg-gradient-to-r from-violet-200 via-sky-200 to-rose-200" />}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------- actions ---------------------------- */

/** Pastel stand-in for CuteUI's `AddButton`. */
export function ChalkAddButton({ onClick, label }: { onClick: () => void; label: string; theme?: Theme }) {
  return (
    <button onClick={onClick} className={chalkBtnSolid}>
      <span className="text-base leading-none">＋</span>{label}
    </button>
  );
}

/** The round add button that floats over the bottom corner on phones. */
export function ChalkFab({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} aria-label={label} title={label}
      className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-sky-600 text-2xl text-white shadow-[0_18px_34px_-16px_rgba(56,189,248,1)] transition-all duration-200 hover:-translate-y-1 hover:scale-105 active:scale-95 md:hidden">
      <span className="leading-none">＋</span>
    </button>
  );
}

/* ---------------------------- palette ---------------------------- */

/**
 * Pastel pairings, keyed by name.
 *
 * One place decides what "rose" looks like, so a card, a pill and a tile for
 * the same tone cannot drift apart. `card` is for a surface, `ink` for text on
 * it, `pill` for a dashed chip, `grad` for a two-stop tile gradient.
 */
export const CHALK_TONES: Record<string, { grad: string; card: string; ink: string; pill: string }> = {
  sky: {
    grad: 'from-sky-100 to-cyan-100', card: 'border-sky-200/80 bg-sky-50/80',
    ink: 'text-sky-600', pill: 'border-sky-200 bg-sky-50/80 text-sky-700',
  },
  violet: {
    grad: 'from-violet-100 to-rose-100', card: 'border-violet-200/80 bg-violet-50/80',
    ink: 'text-violet-600', pill: 'border-violet-200 bg-violet-50/80 text-violet-700',
  },
  indigo: {
    grad: 'from-indigo-100 to-violet-100', card: 'border-indigo-200/80 bg-indigo-50/80',
    ink: 'text-indigo-600', pill: 'border-indigo-200 bg-indigo-50/80 text-indigo-700',
  },
  emerald: {
    grad: 'from-emerald-100 to-teal-100', card: 'border-emerald-200/80 bg-emerald-50/80',
    ink: 'text-emerald-600', pill: 'border-emerald-200 bg-emerald-50/80 text-emerald-700',
  },
  teal: {
    grad: 'from-teal-100 to-sky-100', card: 'border-teal-200/80 bg-teal-50/80',
    ink: 'text-teal-600', pill: 'border-teal-200 bg-teal-50/80 text-teal-700',
  },
  amber: {
    grad: 'from-amber-100 to-orange-100', card: 'border-amber-200/80 bg-amber-50/80',
    ink: 'text-amber-600', pill: 'border-amber-200 bg-amber-50/80 text-amber-700',
  },
  rose: {
    grad: 'from-rose-100 to-pink-100', card: 'border-rose-200/80 bg-rose-50/70',
    ink: 'text-rose-500', pill: 'border-rose-200 bg-rose-50/70 text-rose-600',
  },
  slate: {
    grad: 'from-slate-100 to-slate-200', card: 'border-slate-200 bg-slate-50/80',
    ink: 'text-slate-500', pill: 'border-slate-200 bg-slate-50/80 text-slate-500',
  },
};

/** Cycle order for anything that needs a colour per row without being told one. */
export const CHALK_CYCLE = ['sky', 'violet', 'emerald', 'amber', 'rose', 'teal', 'indigo', 'slate'];

/** The tile an emoji or a pair of initials sits on. */
export const chalkTile =
  'flex shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-white/70 shadow-[0_10px_22px_-16px_rgba(129,116,178,0.95)]';

/** Same tile, sized down for a dense table cell. */
export const chalkTileSm = 'flex shrink-0 items-center justify-center rounded-xl border border-white/90 bg-white/70 shadow-sm';

/** Two letters out of a name, on a pastel tile — so a list of names reads as faces. */
export function ChalkMonogram({ name, tone = 'violet', size = 'md', emoji }: {
  name?: string; tone?: string; size?: 'sm' | 'md'; emoji?: string;
}) {
  const t = CHALK_TONES[tone] || CHALK_TONES.violet;
  const initials = (name || '?').trim().split(/\s+/).slice(0, 2)
    .map(w => w[0]).join('').toUpperCase();
  return (
    <span className={`${size === 'sm' ? chalkTileSm : chalkTile} bg-gradient-to-br ${t.grad} ${t.ink} ${
      size === 'sm' ? 'h-8 w-8 text-xs' : 'h-11 w-11 text-sm'} font-extrabold`}>
      {emoji || initials}
    </span>
  );
}

/** A dashed pastel chip. Give it `onClick` and it becomes a toggle. */
export function ChalkPill({ tone = 'slate', emoji, title, onClick, children }: {
  tone?: string; emoji?: string; title?: string; children?: ReactNode;
  onClick?: () => void;
}) {
  const t = CHALK_TONES[tone] || CHALK_TONES.slate;
  const cls = `inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed px-2.5 py-0.5 text-[10px] font-extrabold ${t.pill}`;
  return onClick ? (
    <button type="button" onClick={onClick} title={title}
      className={`${cls} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_16px_-12px_rgba(129,116,178,0.95)] active:translate-y-0 active:scale-95`}>
      {emoji}{children}
    </button>
  ) : (
    <span className={cls} title={title}>{emoji}{children}</span>
  );
}

/* ---------------------------- tables ---------------------------- */

export const chalkTh =
  'px-3 py-2 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-500';

export const chalkTd = 'px-3 py-2 text-xs';

export const chalkRow =
  'border-b border-dashed border-violet-100 transition-colors duration-150 hover:bg-violet-50/40';

/** The scrolling frame a chalk table sits in. */
export function ChalkTable({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-x-auto rounded-[1.5rem] border border-dashed border-violet-200/80 bg-white/70 shadow-inner ${className}`}>
      {children}
    </div>
  );
}

/* ---------------------------- states ---------------------------- */

/** The candy-spinner: one pastel ring turning over cream. */
export function ChalkLoading({ label, sub }: { label: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14">
      <div className="h-14 w-14 animate-spin rounded-full bg-[conic-gradient(from_0deg,#c4b5fd,#bae6fd,#fbcfe8,#fde68a,#c4b5fd)] p-[6px]">
        <div className="h-full w-full rounded-full bg-[#fffdf7]" />
      </div>
      <p className="mt-4 animate-pulse text-sm font-bold text-slate-500">{label}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

/** A "nothing here yet" tile that offers the way out instead of just apologising. */
export function ChalkEmpty({ emoji, title, hint, actionLabel, onAction }: {
  emoji: string; title: string; hint?: string; actionLabel?: string; onAction?: () => void;
}) {
  return (
    <div className="py-10 text-center">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.75rem] border border-white bg-gradient-to-br from-sky-100 via-violet-100 to-rose-100 text-4xl shadow-inner">
        {emoji}
      </div>
      <p className="mt-3 text-sm font-bold text-slate-600">{title}</p>
      {hint && <p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">{hint}</p>}
      {actionLabel && onAction && (
        <button onClick={onAction} className={`${chalkBtn} mt-4`}>✨ {actionLabel}</button>
      )}
    </div>
  );
}

/* ---------------------------- pager ----------------------------- */

const navBtn =
  'rounded-full border border-dashed border-violet-200 bg-white/80 text-[11px] font-extrabold text-slate-500 '
  + 'transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 '
  + 'active:translate-y-0 active:scale-95 disabled:opacity-40 disabled:hover:translate-y-0';

const navSolid =
  'h-8 w-8 rounded-full bg-gradient-to-r from-emerald-500 to-sky-600 text-[11px] font-extrabold text-white '
  + 'shadow-[0_10px_18px_-12px_rgba(56,189,248,0.95)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95';

/**
 * Page numbers on a chalk strip, with the "showing X of Y" caption beside them.
 *
 * Renders nothing when everything already fits on one page — an empty bar reads
 * as a broken control, not as "no more pages". `compact` drops the card frame
 * and the padding, for a list that is already sitting inside one.
 */
export function ChalkPager({ page, pageSize, total, onPage, unit = 'items', compact }: {
  page: number; pageSize: number; total: number; onPage: (p: number) => void;
  unit?: string; compact?: boolean;
}) {
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;

  let start = Math.max(1, page - 2);
  if (start + 4 > totalPages) start = Math.max(1, totalPages - 4);
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const pages = Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
    const n = start + i;
    if (n > totalPages) return null;
    return (
      <button key={n} onClick={() => onPage(n)}
        className={n === page ? navSolid : `${navBtn} h-8 w-8`}>
        {n}
      </button>
    );
  });

  const prev = (
    <button disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${navBtn} px-3.5 py-1.5`}>
      ← Prev
    </button>
  );
  const next = (
    <button disabled={page >= totalPages} onClick={() => onPage(page + 1)} className={`${navBtn} px-3.5 py-1.5`}>
      Next →
    </button>
  );

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-2">
        <p className="text-[10px] text-slate-500">
          📖 <b className="text-slate-700">{from}</b>–<b className="text-slate-700">{to}</b> of{' '}
          <b className="text-slate-700">{total}</b> {unit}
        </p>
        <div className="flex items-center gap-1">
          {prev}{pages}{next}
        </div>
      </div>
    );
  }

  return (
    <div className="chalk-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="text-[11px] text-slate-500">
        📖 Showing <b className="text-slate-700">{from}</b> – <b className="text-slate-700">{to}</b> of{' '}
        <b className="text-slate-700">{total}</b> {unit}
      </p>
      <div className="flex items-center gap-1.5">
        {prev}{pages}{next}
      </div>
    </div>
  );
}

/* ---------------------------- modal ----------------------------- */

/**
 * A chalk form dialog.
 *
 * `Modal` in CuteUI paints its banner with a saturated gradient and white text;
 * on the pastel washes used here that lands near 2:1, so the banner is a light
 * gradient with slate ink instead.
 */
export function ChalkModal({ title, subtitle, emoji, onClose, children, footer, wide, size }: {
  title: string; subtitle?: string; emoji: string; onClose: () => void;
  children: ReactNode; footer?: ReactNode; wide?: boolean;
  /** Explicit width, for dialogs that carry a wide table. */
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const width = size
    ? ({ sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-3xl', xl: 'max-w-5xl' })[size]
    : (wide ? 'max-w-3xl' : 'max-w-lg');
  // Rendered through a portal so the dialog lands on <body>. Any ancestor with
  // `overflow: hidden`, `transform` or a stacking context clips a fixed overlay
  // and starts it scrolled part-way down the page - which is exactly what
  // happened to the modals opened from inside the scrollable payroll tables.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}>
      {/* Same card recipe as the other two dialogs - rounded-[28px], a soft ring
          for the edge against a pastel page, a wide shadow, a tinted footer bar -
          so a chalk dialog and a cute dialog read as one family. Only the banner
          stays light, for the contrast reason documented above. */}
      <div className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-[28px] bg-white ring-1 ring-slate-900/5 shadow-[0_32px_70px_-28px_rgba(15,23,42,0.45)] ${width}`}
        onClick={e => e.stopPropagation()}>
        <div className="relative shrink-0 overflow-hidden border-b border-sky-100 bg-gradient-to-r from-sky-100/90 via-violet-100/90 to-rose-100/90 px-6 py-5">
          <div className="absolute -top-10 -right-8 h-28 w-28 rounded-full bg-white/60 blur-2xl" />
          <div className="absolute -bottom-12 left-12 h-24 w-24 rounded-full bg-amber-100/70 blur-xl" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-white/75 text-2xl shadow-sm">
                {emoji}
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-heading text-lg font-extrabold text-slate-700">{title}</h2>
                {subtitle && <p className="truncate text-xs font-medium text-slate-500">{subtitle}</p>}
              </div>
            </div>
            <button onClick={onClose} aria-label="Close"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xl leading-none text-slate-400 transition-colors hover:bg-white/80 hover:text-rose-400">
              &times;
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-slate-100 bg-gradient-to-r from-slate-50 to-violet-50/70 px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The chalk counterpart of `ModalFooter`. */
export function ChalkModalFooter({ onCancel, onSubmit, saving, submitLabel = 'Save' }: {
  onCancel: () => void; onSubmit: () => void; saving?: boolean; submitLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button onClick={onCancel} className={chalkBtn}>Cancel</button>
      <button onClick={onSubmit} disabled={saving} className={chalkBtnSolid}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </div>
  );
}

/* ---------------------------- footers --------------------------- */

/** The small dashed footnote that explains what a screen is showing. */
export function ChalkFootnote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 px-3.5 py-2.5 text-[10px] text-slate-400">
      {children}
    </p>
  );
}
