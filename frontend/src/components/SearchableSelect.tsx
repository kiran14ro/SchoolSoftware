import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';

interface Option {
  value: number | string;
  label: string;
}

interface Props {
  value: number | string;
  onChange: (val: any) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export default function SearchableSelect({ value, onChange, options, placeholder = 'Select...', className = '', disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  const selected = options.find(o => o.value === value);

  const filtered = useMemo(() => {
    if (!query) return options;
    const q = query.toLowerCase();
    return options.filter(o => o.label.toLowerCase().includes(q));
  }, [options, query]);

  useEffect(() => { setHighlight(0); }, [query]);

  const calcPosition = useCallback(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const vpH = window.innerHeight;
    const spaceBelow = vpH - rect.bottom;
    const DROPDOWN_MAX_H = 260;
    const openAbove = spaceBelow < DROPDOWN_MAX_H + 20 && rect.top > spaceBelow;

    setDropdownStyle({
      position: 'fixed',
      ...(openAbove
        ? { bottom: `${vpH - rect.top + 4}px`, top: 'auto' }
        : { top: `${rect.bottom + 4}px`, bottom: 'auto' }),
      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 180) - 8))}px`,
      width: `${Math.max(rect.width, 180)}px`,
    });
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      calcPosition();
      setTimeout(() => hiddenRef.current?.focus(), 50);
      const onScroll = () => calcPosition();
      const onResize = () => calcPosition();
      window.addEventListener('scroll', onScroll, true);
      window.addEventListener('resize', onResize);
      return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onResize); };
    }
  }, [open, calcPosition]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler);
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('touchstart', handler); };
  }, [open]);

  const select = (val: any) => { onChange(val); setOpen(false); };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlight(h => Math.min(h + 1, filtered.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight(h => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (filtered[highlight]) select(filtered[highlight].value); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  const baseCls = 'w-full flex items-center justify-between text-left transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
  const fallbackCls = 'px-3 py-2.5 min-h-[42px] border border-slate-200 rounded-xl text-sm text-slate-700 bg-white focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 hover:border-sky-300 hover:bg-slate-50/50 active:bg-sky-50';

  return (
    <div ref={ref} className="relative w-full">
      <button type="button" disabled={disabled} onClick={() => !disabled && setOpen(o => !o)}
        className={`${baseCls} ${className || fallbackCls} ${open ? 'ring-2 ring-sky-400/20' : ''}`}>
        <span className={`truncate ${selected ? 'text-slate-700 font-medium' : 'text-slate-400' }`}>
          {selected ? selected.label : placeholder}
        </span>
        <svg className={`w-4 h-4 text-slate-400 shrink-0 ml-2 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {open && createPortal(
        <div style={dropdownStyle} className="z-[9999] bg-white/95 backdrop-blur-md border border-white/80 rounded-2xl shadow-2xl overflow-hidden animate-slideDown"
          onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}>
          <div className="px-3 py-2 border-b border-slate-100">
            <div className="flex items-center gap-2 bg-slate-50 rounded-xl px-2.5 py-2">
              <span className="text-slate-400 text-sm shrink-0">🔍</span>
              <input ref={hiddenRef} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={handleKey}
                placeholder="Search..."
                className="w-full bg-transparent text-sm text-slate-700 focus:outline-none placeholder:text-slate-400 py-0.5" />
            </div>
          </div>
          <div className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-xs text-slate-400 text-center">No results found</div>
            ) : (
              filtered.map((o, i) => (
                <button key={o.value} type="button" onClick={() => select(o.value)} onMouseEnter={() => setHighlight(i)}
                  className={`w-full text-left px-3 py-2.5 min-h-[40px] text-sm flex items-center transition-colors ${o.value === value ? 'bg-sky-50 text-sky-700 font-semibold' : highlight === i ? 'bg-sky-50/50 text-slate-700' : 'text-slate-600 hover:bg-slate-50 active:bg-sky-50' }`}>
                  {o.label}
                </button>
              ))
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
