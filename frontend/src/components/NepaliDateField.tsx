import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  getCurrentBsDateObject,
  getLocalDateString,
  bsToJsDate,
  isBsDateSelectable,
  isBsDateInRange,
  isBsToday,
  formatBsDateForInput,
  getBsDaysInMonth,
  getBsFirstDayOfMonth,
  BS_MONTH_NAMES,
  BS_DAY_NAMES,
} from '../utils/nepaliDate';

interface NepaliCalendarPickerProps {
  value?: string;
  onChange: (date: string) => void;
  onAdChange?: (date: string) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  error?: string;
  minDate?: string;
  maxDate?: string;
  className?: string;
  showTodayButton?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

interface CalendarMonth {
  year: number;
  month: number;
  day: number;
}

const DAY_COLORS = ['text-red-400', 'text-blue-500', 'text-amber-500', 'text-emerald-500', 'text-indigo-500', 'text-sky-400', 'text-cyan-500'];

export default function NepaliCalendarPicker({
  value,
  onChange,
  onAdChange,
  label,
  placeholder = 'Select date',
  required = false,
  error,
  minDate,
  maxDate,
  className = '',
  showTodayButton = true,
  disabled = false,
  compact = false,
}: NepaliCalendarPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<CalendarMonth | null>(null);
  const [currentMonth, setCurrentMonth] = useState<CalendarMonth>(() => getCurrentBsDateObject());
  const [inputMode, setInputMode] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({});
  const today = getCurrentBsDateObject();

  useEffect(() => {
    if (value) {
      const parsed = value.split('-').map(Number);
      if (parsed.length === 3 && !parsed.some(isNaN)) {
        setSelectedDate({ year: parsed[0], month: parsed[1] - 1, day: parsed[2] });
      } else {
        setSelectedDate(null);
      }
    } else {
      setSelectedDate(null);
    }
  }, [value]);

  const handleInputSubmit = () => {
    const parts = inputValue.split(/[/\-\.]/).map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      const [y, m, d] = parts;
      if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 32) {
        const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        onChange(dateStr);
        if (onAdChange) {
          try {
            const jsDate = bsToJsDate(dateStr);
            if (jsDate) onAdChange(getLocalDateString(jsDate));
          } catch {}
        }
        setIsOpen(false);
        setInputMode(false);
        return;
      }
    }
    toast.error('Invalid date format. Use YYYY-MM-DD');
  };

  const handleQuickYear = (year: number) => {
    setCurrentMonth({ ...currentMonth, year });
  };

  const handleQuickMonth = (month: number) => {
    setCurrentMonth({ ...currentMonth, month });
  };

  const calcPosition = useCallback(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const vpH = window.innerHeight;
    const spaceBelow = vpH - rect.bottom;
    const calH = 320;
    const openAbove = spaceBelow < calH + 10 && rect.top > spaceBelow;

    setPopupStyle({
      position: 'fixed',
      ...(openAbove
        ? { bottom: `${vpH - rect.top + 6}px`, top: 'auto' }
        : { top: `${rect.bottom + 6}px`, bottom: 'auto' }),
      left: `${Math.max(8, Math.min(rect.left, window.innerWidth - 290))}px`,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    calcPosition();
    const onScroll = () => calcPosition();
    const onResize = () => calcPosition();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onResize); };
  }, [isOpen, calcPosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('touchstart', handler);
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('touchstart', handler); };
  }, [isOpen]);

  const isDateSelectable = (date: CalendarMonth): boolean => {
    if (!minDate) return true;
    return isBsDateSelectable(date, minDate);
  };

  const isDateInRange = (date: CalendarMonth): boolean => {
    if (!maxDate) return true;
    return isBsDateInRange(date, maxDate);
  };

  const isTodayFn = (date: CalendarMonth): boolean => {
    return isBsToday(date);
  };

  const isSelectedFn = (date: CalendarMonth): boolean => {
    return selectedDate?.year === date.year && selectedDate?.month === date.month && selectedDate?.day === date.day;
  };

  const formatDateForInput = (date: CalendarMonth): string =>
    formatBsDateForInput(date);

  const handleDateClick = (day: number) => {
    const newDate: CalendarMonth = { year: currentMonth.year, month: currentMonth.month, day };
    if (!isDateSelectable(newDate) || !isDateInRange(newDate)) return;
    setSelectedDate(newDate);
    const dateStr = formatDateForInput(newDate);
    onChange(dateStr);
    if (onAdChange) {
      try {
        const jsDate = bsToJsDate(dateStr);
        if (jsDate) onAdChange(getLocalDateString(jsDate));
      } catch {}
    }
    setIsOpen(false);
  };

  const handlePrevMonth = () => {
    const newMonth = currentMonth.month === 0 ? 11 : currentMonth.month - 1;
    const newYear = currentMonth.month === 0 ? currentMonth.year - 1 : currentMonth.year;
    if (newYear < 2000 || newYear > 2100) return;
    setCurrentMonth({ year: newYear, month: newMonth, day: 1 });
  };

  const handleNextMonth = () => {
    const newMonth = currentMonth.month === 11 ? 0 : currentMonth.month + 1;
    const newYear = currentMonth.month === 11 ? currentMonth.year + 1 : currentMonth.year;
    if (newYear < 2000 || newYear > 2100) return;
    setCurrentMonth({ year: newYear, month: newMonth, day: 1 });
  };

  const renderCalendarDays = () => {
    const daysInMonth = getBsDaysInMonth(currentMonth.year, currentMonth.month);
    const firstDay = getBsFirstDayOfMonth(currentMonth.year, currentMonth.month);
    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(<div key={`e-${i}`} />);
    for (let day = 1; day <= daysInMonth; day++) {
      const date: CalendarMonth = { year: currentMonth.year, month: currentMonth.month, day };
      const selectable = isDateSelectable(date) && isDateInRange(date);
      const selected = isSelectedFn(date);
      const todayFlag = isTodayFn(date);
      days.push(
        <button key={day} type="button" onClick={() => handleDateClick(day)} disabled={!selectable}
          title={`${day} ${BS_MONTH_NAMES[currentMonth.month]} ${currentMonth.year}`}
          className={`w-8 h-8 sm:w-7 sm:h-7 text-[11px] rounded-lg font-medium transition-all duration-200
            ${!selectable ? 'text-gray-300 cursor-not-allowed'
              : selected ? 'bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-md shadow-blue-200 scale-110 font-bold'
              : todayFlag ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-200 font-bold ring-2 ring-amber-200'
              : 'text-gray-600 hover:bg-gradient-to-br hover:from-blue-50 hover:to-sky-50 hover:text-blue-700 active:bg-blue-100' }`}>
          {day}
        </button>
      );
    }
    return days;
  };

  const formatSelectedDate = () => {
    if (!selectedDate) return placeholder;
    return `${selectedDate.day} ${BS_MONTH_NAMES[selectedDate.month]} ${selectedDate.year}`;
  };

  const handleTodayClick = () => {
    const d: CalendarMonth = { year: today.year, month: today.month, day: today.day };
    setSelectedDate(d);
    const dateStr = formatDateForInput(d);
    onChange(dateStr);
    if (onAdChange) {
      try {
        const jsDate = bsToJsDate(dateStr);
        if (jsDate) onAdChange(getLocalDateString(jsDate));
      } catch {}
    }
    setIsOpen(false);
  };

  const years = Array.from({ length: 101 }, (_, i) => 2000 + i);
  const months = Array.from({ length: 12 }, (_, i) => i);

  const calendar = isOpen && createPortal(
    <div style={popupStyle} className="z-[9999] w-[min(300px,calc(100vw-32px))] bg-white/95 backdrop-blur-md border border-white/80 rounded-2xl shadow-2xl shadow-sky-100/50 animate-scaleIn overflow-hidden"
      onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}>

      <div className="bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 px-3 py-2.5 relative overflow-hidden">
        <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full blur-xl" />
        <div className="absolute -bottom-4 -left-4 w-12 h-12 bg-white/10 rounded-full blur-xl" />
        <div className="relative flex items-center justify-between">
          <button type="button" onClick={handlePrevMonth} className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
            disabled={currentMonth.year <= 2000 && currentMonth.month === 0}>
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <div className="flex items-center gap-1">
            <select value={currentMonth.year} onChange={e => handleQuickYear(Number(e.target.value))}
              className="bg-white/20 text-white text-xs font-bold rounded-lg px-1.5 py-1 outline-none cursor-pointer [&>option]:text-gray-800">
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <select value={currentMonth.month} onChange={e => handleQuickMonth(Number(e.target.value))}
              className="bg-white/20 text-white text-xs font-bold rounded-lg px-1.5 py-1 outline-none cursor-pointer [&>option]:text-gray-800">
              {months.map(m => <option key={m} value={m}>{BS_MONTH_NAMES[m]}</option>)}
            </select>
          </div>
          <button type="button" onClick={handleNextMonth} className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
            disabled={currentMonth.year >= 2100 && currentMonth.month === 11}>
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>

      <div className="px-3 pt-2.5 pb-1">
        <div className="grid grid-cols-7 gap-0.5 mb-1">
          {BS_DAY_NAMES.map((d, i) => <div key={d} className={`text-center text-[10px] font-bold ${DAY_COLORS[i]} py-0.5`}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {renderCalendarDays()}
        </div>
      </div>

      <div className="px-3 pb-2">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleInputSubmit()}
            placeholder="YYYY-MM-DD"
            className="flex-1 px-2.5 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300"
          />
          <button type="button" onClick={handleInputSubmit}
            className="px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-sky-500 to-indigo-500 rounded-lg hover:from-sky-600 hover:to-indigo-600 transition-all">
            OK
          </button>
        </div>
      </div>

      {showTodayButton && (
        <div className="flex gap-1.5 mx-3 mb-2.5 mt-1.5 pt-2 border-t border-gray-100">
          <button type="button" onClick={handleTodayClick} className="flex-1 px-3 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-700 hover:to-blue-600 rounded-lg transition-all shadow-sm shadow-blue-200 min-h-[40px]">आज</button>
          <button type="button" onClick={() => setIsOpen(false)} className="flex-1 px-3 py-2.5 text-xs font-semibold text-gray-500 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors min-h-[40px]">बन्द</button>
        </div>
      )}
    </div>,
    document.body
  );

  return (
    <div ref={ref} className={`relative ${className}`}>
      {label && (
        <label className="text-[13px] font-semibold text-slate-600 mb-1.5 block">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <button type="button" onClick={() => !disabled && setIsOpen(!isOpen)} disabled={disabled}
        className={`w-full flex items-center justify-between bg-white transition-all duration-200
          focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300
          ${compact
            ? 'px-2 py-1 min-h-[28px] border text-[10px] rounded-md gap-1'
            : 'px-3 py-2.5 min-h-[42px] border rounded-xl text-sm'}
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-sky-300 active:bg-sky-50' }
          ${error ? 'border-rose-300 bg-rose-50' : selectedDate ? 'border-sky-200 bg-sky-50/30' : 'border-slate-200' }
          ${selectedDate ? 'text-slate-700 font-medium' : 'text-slate-400' }`}>
        <span className="truncate flex items-center text-left">
          {selectedDate && (
            <span className={`rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 shrink-0 ${compact ? 'w-1 h-1 mr-1' : 'w-1.5 h-1.5 mr-1.5'}`} />
          )}
          {formatSelectedDate()}
        </span>
        <svg className={`shrink-0 ml-1 transition-colors ${selectedDate ? 'text-sky-500' : 'text-slate-400' } ${compact ? 'w-3 h-3' : 'w-4 h-4'}`} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
        </svg>
      </button>
      {calendar}
      {error && <p className="mt-1 text-[11px] text-rose-500 font-medium">{error}</p>}
    </div>
  );
}
