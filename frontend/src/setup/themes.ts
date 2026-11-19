import type { SetupTheme } from './types';

/**
 * Colour presets for a setup group. Every group picks one, so a new group only
 * needs a key here instead of a copy-pasted set of Tailwind classes.
 *
 * `btn` / `btnShadow` / `softText` are the CuteUI tokens - the setup shell maps
 * them onto the shared `Theme` object so every group renders with the same
 * components as the rest of the app.
 */
export const THEMES = {
  sky: {
    activeBg: 'bg-sky-500/10',
    activeText: 'text-[#0284C7]',
    activeDesc: 'text-[#075985]/70',
    activeBorder: 'border-[#075985]/30',
    underline: 'from-[#0284C7] to-[#075985]',
    tabActive: 'bg-gradient-to-br from-[#0284C7] to-[#075985] text-white border-transparent shadow-lg shadow-sky-200/60',
    tabIdle: 'bg-white text-gray-600 border-gray-100 hover:border-sky-200 hover:shadow-md hover:shadow-sky-100/50 hover:-translate-y-0.5',
    btn: 'from-sky-500 to-indigo-500',
    btnShadow: 'shadow-sky-200/50',
    icon: 'from-sky-100 to-indigo-100',
    text: 'text-sky-700',
    softBg: 'bg-sky-50',
    softText: 'text-sky-600',
  },
  emerald: {
    activeBg: 'bg-emerald-500/10',
    activeText: 'text-emerald-400',
    activeDesc: 'text-emerald-500/70',
    activeBorder: 'border-emerald-500/30',
    underline: 'from-emerald-500 to-teal-500',
    tabActive: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-transparent shadow-lg shadow-emerald-200/60',
    tabIdle: 'bg-white text-gray-600 border-gray-100 hover:border-emerald-200 hover:shadow-md hover:shadow-emerald-100/50 hover:-translate-y-0.5',
    btn: 'from-emerald-500 to-teal-500',
    btnShadow: 'shadow-emerald-200/50',
    icon: 'from-emerald-100 to-teal-100',
    text: 'text-emerald-700',
    softBg: 'bg-emerald-50',
    softText: 'text-emerald-600',
  },
  amber: {
    activeBg: 'bg-amber-500/10',
    activeText: 'text-amber-400',
    activeDesc: 'text-amber-500/70',
    activeBorder: 'border-amber-500/30',
    underline: 'from-amber-500 to-orange-500',
    tabActive: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-transparent shadow-lg shadow-amber-200/60',
    tabIdle: 'bg-white text-gray-600 border-gray-100 hover:border-amber-200 hover:shadow-md hover:shadow-amber-100/50 hover:-translate-y-0.5',
    btn: 'from-amber-500 to-orange-500',
    btnShadow: 'shadow-amber-200/50',
    icon: 'from-amber-100 to-orange-100',
    text: 'text-amber-700',
    softBg: 'bg-amber-50',
    softText: 'text-amber-600',
  },
  rose: {
    activeBg: 'bg-rose-500/10',
    activeText: 'text-rose-400',
    activeDesc: 'text-rose-500/70',
    activeBorder: 'border-rose-500/30',
    underline: 'from-rose-500 to-sky-500',
    tabActive: 'bg-gradient-to-br from-rose-500 to-sky-500 text-white border-transparent shadow-lg shadow-rose-200/60',
    tabIdle: 'bg-white text-gray-600 border-gray-100 hover:border-rose-200 hover:shadow-md hover:shadow-rose-100/50 hover:-translate-y-0.5',
    btn: 'from-rose-500 to-sky-500',
    btnShadow: 'shadow-rose-200/50',
    icon: 'from-rose-100 to-sky-100',
    text: 'text-rose-700',
    softBg: 'bg-rose-50',
    softText: 'text-rose-600',
  },
  cyan: {
    activeBg: 'bg-cyan-500/10',
    activeText: 'text-cyan-400',
    activeDesc: 'text-cyan-500/70',
    activeBorder: 'border-cyan-500/30',
    underline: 'from-cyan-500 to-sky-500',
    tabActive: 'bg-gradient-to-br from-cyan-500 to-sky-600 text-white border-transparent shadow-lg shadow-cyan-200/60',
    tabIdle: 'bg-white text-gray-600 border-gray-100 hover:border-cyan-200 hover:shadow-md hover:shadow-cyan-100/50 hover:-translate-y-0.5',
    btn: 'from-cyan-500 to-sky-600',
    btnShadow: 'shadow-cyan-200/50',
    icon: 'from-cyan-100 to-sky-100',
    text: 'text-cyan-700',
    softBg: 'bg-cyan-50',
    softText: 'text-cyan-600',
  },
  violet: {
    activeBg: 'bg-violet-500/10',
    activeText: 'text-violet-400',
    activeDesc: 'text-violet-500/70',
    activeBorder: 'border-violet-500/30',
    underline: 'from-violet-500 to-purple-500',
    tabActive: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white border-transparent shadow-lg shadow-violet-200/60',
    tabIdle: 'bg-white text-gray-600 border-gray-100 hover:border-violet-200 hover:shadow-md hover:shadow-violet-100/50 hover:-translate-y-0.5',
    btn: 'from-violet-500 to-purple-600',
    btnShadow: 'shadow-violet-200/50',
    icon: 'from-violet-100 to-purple-100',
    text: 'text-violet-700',
    softBg: 'bg-violet-50',
    softText: 'text-violet-600',
  },
} satisfies Record<string, SetupTheme>;

export type ThemeKey = keyof typeof THEMES;
