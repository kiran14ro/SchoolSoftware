import type { ReactNode } from 'react';

/** A soft, labelled home for a group of dashboard cards/tables. */
export function DashSection({
  emoji,
  title,
  sub,
  right,
  children,
  tone = 'sky',
}: {
  emoji: string;
  title: string;
  sub?: string;
  right?: ReactNode;
  children: ReactNode;
  tone?: 'sky' | 'rose' | 'violet' | 'emerald' | 'amber';
}) {
  return (
    <section className={`fin-section fin-section--${tone}`}>
      <div className="fin-section-head">
        <div className="fin-section-title">
          <span className="fin-section-icon">{emoji}</span>
          <div className="min-w-0">
            <h2 className="fin-section-heading">{title}</h2>
            {sub && <p className="fin-section-sub">{sub}</p>}
          </div>
        </div>
        {right && <div className="fin-section-right">{right}</div>}
      </div>
      {children}
    </section>
  );
}

/** Dashboard stat tile: same pastel cards, steadier number typography. */
export function DashStat({
  emoji,
  label,
  value,
  hint,
  gradient,
  ring,
}: {
  emoji: string;
  label: string;
  value: ReactNode;
  hint?: string;
  gradient: string;
  ring: string;
}) {
  return (
    <div className={`fin-stat relative overflow-hidden rounded-2xl border ${ring} bg-gradient-to-br ${gradient} p-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg`}>
      <div className="pointer-events-none absolute -right-2 -top-3 text-4xl opacity-15 select-none">{emoji}</div>
      <div className="fin-stat-top relative">
        <span className="fin-stat-icon">{emoji}</span>
        <span className="fin-stat-label">{label}</span>
      </div>
      <p className="fin-stat-value relative">{value}</p>
      {hint && <p className="fin-stat-hint relative">{hint}</p>}
    </div>
  );
}
