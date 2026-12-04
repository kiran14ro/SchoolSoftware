import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { EmptyState, Panel, SectionTitle, type Theme } from './CuteUI';

type Margin = { top: number; right: number; bottom: number; left: number };

export interface ChartSize {
  /** The panel is phone-sized, so drop anything that needs room. */
  narrow: boolean;
  /** Every panel in a dashboard row shares this plot height, so the cards line
   *  up whether they hold a bar chart, a pie or a plain list. */
  height: number;
  fontSize: number;
  /** Gutter for the numeric headcount ticks. */
  yAxisWidth: number;
  /** Gutter for the employment-type names. */
  categoryAxisWidth: number;
  pieOuterRadius: number;
  pieInnerRadius: number;
  barMaxSize: number;
  barGap: number;
  barRadius: number;
  margin: Margin;
  /** Horizontal bars need a wider right gutter for the value labels. */
  marginHorizontal: Margin;
  grid: { strokeDasharray: string; stroke: string };
  gridHorizontal: { strokeDasharray: string; stroke: string };
  axis: { stroke: string; tick: { fontSize: number; fill: string } };
  legend: { fontSize: number; paddingTop: number };
  tooltip: {
    cursor: { fill: string };
    contentStyle: Record<string, string | number>;
    labelStyle: Record<string, string | number>;
    itemStyle: Record<string, string | number>;
  };
  /** Renders the `Name 42%` caption under a pie slice. */
  pieLabel: (props: any) => JSX.Element;
}

/** A dashboard panel is ~300px on a phone and ~400px+ above that, so one
 *  breakpoint is enough - charts only need to know which side they are on. */
const NARROW = 420;
/** Below this the panel is too cramped for the default 11px labels. */
const TIGHT = 340;

/** Shared look: one axis colour, one grid, one radius, one tooltip skin. Every
 *  chart on the dashboard pulls from here instead of repeating literals. */
const AXIS_STROKE = '#cbd5e1';
const TICK_FILL = '#94a3b8';
const GRID_STROKE = '#f1f5f9';
const GRID_DASH = '3 3';
const CURSOR_FILL = '#f1f5f9';
const BAR_RADIUS = 6;

const margin = (right: number, bottom = 4): Margin => ({ top: 8, right, bottom, left: 4 });

export function chartSize(width: number): ChartSize {
  const narrow = width > 0 && width < NARROW;
  // A four-column dashboard hands each panel roughly a third of the room the
  // old three-column layout did, so text and radii shrink with the panel rather
  // than overflow it.
  const tight = width > 0 && width < TIGHT;
  const fontSize = narrow ? 9 : tight ? 10 : 11;

  return {
    narrow,
    height: narrow ? 230 : tight ? 250 : 280,
    fontSize,
    yAxisWidth: narrow ? 22 : tight ? 24 : 28,
    categoryAxisWidth: narrow ? 70 : tight ? 88 : 108,
    pieOuterRadius: narrow ? 60 : tight ? 72 : 90,
    pieInnerRadius: narrow ? 34 : tight ? 40 : 50,
    barMaxSize: narrow ? 26 : tight ? 34 : 46,
    barGap: 30,
    barRadius: BAR_RADIUS,
    margin: margin(12),
    marginHorizontal: margin(24),
    grid: { strokeDasharray: GRID_DASH, stroke: GRID_STROKE },
    gridHorizontal: { strokeDasharray: GRID_DASH, stroke: GRID_STROKE, horizontal: false } as any,
    axis: { stroke: AXIS_STROKE, tick: { fontSize, fill: TICK_FILL } },
    legend: { fontSize, paddingTop: 2 },
    tooltip: {
      cursor: { fill: CURSOR_FILL },
      contentStyle: {
        borderRadius: 12,
        border: '1px solid #e2e8f0',
        fontSize,
        boxShadow: '0 8px 20px rgba(15,23,42,0.08)',
      },
      labelStyle: { color: '#475569', fontWeight: 700, fontSize },
      itemStyle: { color: '#64748b', fontSize },
    },
    pieLabel: piePercentLabel(fontSize),
  };
}

/** "Male 62%" as a real text node, so every pie caption matches. */
function piePercentLabel(fontSize: number) {
  return ({ name, percent, x, y }: any) => (
    <text x={x} y={y} dy={4} textAnchor="middle" fontSize={fontSize} fontWeight={700} fill="#64748b">
      {name} {Math.round((percent || 0) * 100)}%
    </text>
  );
}

/** Category axes let recharts drop the labels that no longer fit - it measures
 *  the text, so this stays correct at every width. `preserveStartEnd` also
 *  nudges the first and last labels inwards so they are not cut off. */
export const categoryInterval = 'preserveStartEnd' as const;

/** Width of the node it is attached to, so a chart adapts to its own panel
 *  rather than to the viewport. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(Math.round(el.clientWidth));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return [ref, width] as const;
}

export const headcountTip = (value: any) => [`${Number(value)} staff`, 'Headcount'];
export const countTip = (value: any) => [`${Number(value)}`, ''];
export const requestTip = (value: any) => [`${Number(value)} request(s)`, 'Leave'];

/** Vertical gradient fill for bars, declared once and reused by id. */
export function barFill(id: string, from: string, to: string, horizontal = false) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={horizontal ? 1 : 0} y2={horizontal ? 0 : 1}>
      <stop offset="0%" stopColor={from} />
      <stop offset="100%" stopColor={to} />
    </linearGradient>
  );
}

export interface RankRow { name: string; count: number }

/** Column chart for a ranked breakdown - employment type, designation and the
 *  like. Descriptions run along the bottom, the headcount scale runs up the
 *  left, and each bar prints its count on top - the same shape as the
 *  department chart, so the dashboard reads as one set. */
export function RankedBars({
  s, data, from, to, tip = headcountTip,
}: {
  s: ChartSize;
  data: RankRow[];
  from: string;
  to: string;
  tip?: (value: any) => string[];
}) {
  const id = `rank-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <BarChart data={data} margin={{ ...s.margin, top: 18 }} barGap={s.barGap}>
      <CartesianGrid {...s.grid} vertical={false} />
      <XAxis dataKey="name" interval={categoryInterval} axisLine={false} tickLine={false}
        tick={s.axis.tick} stroke={s.axis.stroke} />
      <YAxis width={s.yAxisWidth} axisLine={false} tickLine={false}
        tick={s.axis.tick} stroke={s.axis.stroke} allowDecimals={false} />
      <Tooltip formatter={tip} {...s.tooltip} />
      <Bar dataKey="count" name="Staff" fill={`url(#${id})`}
        radius={[s.barRadius, s.barRadius, 0, 0]} maxBarSize={s.barMaxSize}
        label={{ position: 'top', fill: '#334155', fontSize: s.fontSize, fontWeight: 800 }} />
      <defs>{barFill(id, from, to, false)}</defs>
    </BarChart>
  );
}

interface ChartPanelProps {
  theme: Theme;
  emoji: string;
  title: string;
  sub?: string;
  empty?: boolean;
  emptyEmoji?: string;
  emptyTitle?: string;
  emptyHint?: string;
  children: (s: ChartSize) => ReactNode;
}

/** Panel + title + plot area, then hands the size to the chart so it can fit
 *  itself into whatever room the panel ended up with. The plot area is pinned
 *  to the shared height even when empty, so a row of panels stays aligned. */
export function ChartPanel({
  theme, emoji, title, sub,
  empty = false, emptyEmoji = '\u{1F4CA}', emptyTitle = 'Nothing to show yet', emptyHint = '',
  children,
}: ChartPanelProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const s = chartSize(width);

  return (
    <Panel className="p-4">
      <SectionTitle emoji={emoji} title={title} sub={sub} />
      <div ref={ref} className={empty ? '' : 'mt-2'} style={{ minHeight: s.height }}>
        {empty ? (
          <div className="h-full flex items-center justify-center">
            <EmptyState theme={theme} emoji={emptyEmoji} title={emptyTitle} hint={emptyHint} />
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={s.height}>
            {children(s)}
          </ResponsiveContainer>
        )}
      </div>
    </Panel>
  );
}
