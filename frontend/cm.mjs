// src/components/ChartFrame.tsx
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ResponsiveContainer, XAxis as RechartsXAxis, YAxis as RechartsYAxis } from "recharts";

// src/components/CuteUI.tsx
import { createPortal } from "react-dom";
import { jsx, jsxs } from "react/jsx-runtime";
function Panel({ children, className = "" }) {
  return /* @__PURE__ */ jsx("div", { className: `bg-white/70 backdrop-blur-md rounded-2xl border border-white/80 shadow-lg overflow-hidden ${className}`, children });
}
function SectionTitle({ emoji, title, sub, right }) {
  return /* @__PURE__ */ jsxs("div", { className: "flex items-center justify-between flex-wrap gap-3", children: [
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsxs("h2", { className: "text-base font-bold text-slate-800 font-heading", children: [
        emoji,
        " ",
        title
      ] }),
      sub && /* @__PURE__ */ jsx("p", { className: "text-xs text-slate-400 mt-0.5", children: sub })
    ] }),
    right
  ] });
}
function EmptyState({ emoji, title, hint, actionLabel, onAction, theme }) {
  return /* @__PURE__ */ jsxs("div", { className: "flex flex-col items-center justify-center py-16 px-4 text-center", children: [
    /* @__PURE__ */ jsx("div", { className: "w-20 h-20 bg-gradient-to-br from-sky-100 via-indigo-100 to-rose-100 rounded-3xl flex items-center justify-center text-4xl shadow-inner mb-4 animate-fadeIn", children: emoji }),
    /* @__PURE__ */ jsx("p", { className: "text-slate-700 font-bold", children: title }),
    /* @__PURE__ */ jsx("p", { className: "text-sm text-slate-400 mt-1 max-w-xs", children: hint }),
    actionLabel && onAction && /* @__PURE__ */ jsx(
      "button",
      {
        onClick: onAction,
        className: `mt-4 px-4 py-2 bg-gradient-to-r ${theme ? theme.btn : "from-sky-500 to-indigo-500"} text-white rounded-xl text-sm font-bold ${theme ? theme.btnShadow : "shadow-sky-200/50"} shadow-lg hover:shadow-xl hover:scale-105 transition-all`,
        children: actionLabel
      }
    )
  ] });
}

// src/components/ChartFrame.tsx
import { jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
var clamp = (v, min, max) => Math.min(Math.max(v, min), max);
function chartMetrics(width, labels, opts = {}) {
  const w = clamp(Math.round(width) || 0, 180, 1600);
  const count = labels.length;
  const bp = w < 360 ? "xs" : w < 520 ? "sm" : w < 820 ? "md" : "lg";
  const height = bp === "xs" ? 210 : bp === "sm" ? 240 : bp === "md" ? 260 : 280;
  const fontSize = bp === "xs" ? 9 : 10;
  const valueAxisWidth = fontSize === 9 ? 22 : 26;
  const margin = { top: 8, right: bp === "xs" ? 6 : 14, bottom: 2, left: 0 };
  const advance = fontSize * 0.56;
  const longest = labels.reduce((max, l) => Math.max(max, String(l ?? "").length), 0);
  const needed = longest * advance;
  const plot = Math.max(w - margin.right - valueAxisWidth - 4, 100);
  const items = Math.max(count, 1);
  const GAP = 6;
  const minBox = Math.min(130, Math.max(24, Math.ceil(needed / 2)));
  const layout = (interval) => {
    const box = clamp(Math.floor(plot / (items / interval)) - GAP, minBox, 130);
    return {
      interval,
      box,
      lines: Math.min(2, Math.max(1, Math.ceil(needed / box)))
    };
  };
  let fit = layout(1);
  for (let interval = 1; interval <= items; interval += 1) {
    fit = layout(interval);
    const slots = Math.floor(plot / (fit.box + GAP));
    if (Math.ceil(items / interval) <= slots && needed <= fit.box * fit.lines) break;
  }
  const categoryTickWidth = fit.box;
  const categoryTickLines = fit.lines;
  const tickInterval = fit.interval;
  const showLegend = opts.legend !== false;
  const pieOuterRadius = Math.round(
    clamp(Math.min(w * 0.32, height / 2 - (showLegend ? 34 : 12)), 40, 92)
  );
  return {
    width: w,
    height,
    bp,
    fontSize,
    valueAxisWidth,
    categoryAxisWidth: Math.round(clamp(w * 0.32, 62, 120)),
    categoryTickHeight: fontSize * categoryTickLines + 12,
    categoryTickWidth,
    categoryTickPad: Math.ceil(categoryTickWidth / 2),
    categoryTickLines,
    tickInterval,
    barMaxSize: w < 420 ? 24 : 44,
    legendFont: fontSize,
    pieOuterRadius,
    pieInnerRadius: opts.donut ? Math.round(pieOuterRadius * 0.56) : 0,
    // Beyond a handful of slices the outer labels collide with each other.
    showPieLabels: showLegend && count <= 5,
    margin
  };
}
var XAxisImpl = RechartsXAxis;
var YAxisImpl = RechartsYAxis;
var ChartXAxis = (props) => /* @__PURE__ */ jsx2(XAxisImpl, { ...props });
var ChartYAxis = (props) => /* @__PURE__ */ jsx2(YAxisImpl, { ...props });
var xTickText = (m) => ({
  width: m.categoryTickWidth,
  maxLines: m.categoryTickLines,
  breakAll: true,
  style: { fontSize: m.fontSize }
});
var yCategoryTickText = (m) => ({
  width: m.categoryAxisWidth - 10,
  maxLines: 2,
  breakAll: true,
  style: { fontSize: m.fontSize }
});
var gridStyle = { strokeDasharray: "3 3", stroke: "#f1f5f9" };
var axisTick = (m) => ({ fontSize: m.fontSize });
var legendStyle = (m) => ({
  fontSize: m.legendFont,
  paddingTop: 2
});
var percentLabel = ({ name, percent }) => `${name} ${Math.round((percent || 0) * 100)}%`;
var headcountTip = (value) => [`${Number(value)} staff`, "Headcount"];
var countTip = (value) => [`${Number(value)}`, ""];
var requestTip = (value) => [`${Number(value)} request(s)`, "Leave"];
function useElementWidth(active = true, fallback = 420) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const read = () => {
      const next = el.getBoundingClientRect().width;
      if (next <= 0) return;
      setWidth((prev) => Math.abs(prev - next) < 1 ? prev : Math.round(next));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [active]);
  return { ref, width };
}
function ChartFrame({
  theme,
  emoji,
  title,
  sub,
  right,
  labels,
  legend = true,
  donut = false,
  empty = false,
  emptyEmoji = "\u{1F4CA}",
  emptyTitle = "Nothing to show yet",
  emptyHint,
  children
}) {
  const { ref, width } = useElementWidth(!empty);
  const key = labels.join("\0");
  const m = useMemo(
    () => chartMetrics(width, key ? key.split("\0") : [], { legend, donut }),
    [width, key, legend, donut]
  );
  return /* @__PURE__ */ jsxs2(Panel, { className: "p-4", children: [
    /* @__PURE__ */ jsx2(SectionTitle, { emoji, title, sub, right }),
    empty ? /* @__PURE__ */ jsx2(EmptyState, { theme, emoji: emptyEmoji, title: emptyTitle, hint: emptyHint || "" }) : /* @__PURE__ */ jsx2("div", { ref, className: "mt-2 w-full", style: { height: m.height }, children: /* @__PURE__ */ jsx2(ResponsiveContainer, { width: "100%", height: "100%", children: children(m) }) })
  ] });
}
export {
  ChartFrame,
  ChartXAxis,
  ChartYAxis,
  axisTick,
  chartMetrics,
  countTip,
  gridStyle,
  headcountTip,
  legendStyle,
  percentLabel,
  requestTip,
  useElementWidth,
  xTickText,
  yCategoryTickText
};
