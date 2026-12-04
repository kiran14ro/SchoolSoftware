import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { bellApi, schoolSetup } from '../api';
import { useAuth } from '../context/AuthContext';
import { useDigitalBellEngine, getDeviceId } from '../hooks/useDigitalBellEngine';
import { playBellSound, previewBell, stopBellAudio } from '../utils/bellAudio';
import {
  formatBsFull, formatNpTime, formatAdStrBs, formatIsoBsTime, formatIsoNpTime,
  formatBellTimeNp, formatCountdownNp, weekdayNp, adToBs, bsToAd,
} from '../utils/nepaliDate';
import NepaliCalendarPicker from '../components/NepaliDateField';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, TabCards, NoticeBar, SearchInput,
  Chips, Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, StatusPill, Badge,
  AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter, type TabMeta,
} from '../components/CuteUI';
import type {
  BellSchedule, BellSettings, BellSound, SpecialSchedule, BellTodayResponse,
  BellExecutionLog, BellNotice, BellDevice, BellReportSummary, BellCalendarDay,
  Holiday, WorkingDay, Routine, SchoolProfile,
} from '../types';
import { autoNepali } from '../utils/nepaliTranslit';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const DAY_NAMES_NP = ['आइतबार', 'सोमबार', 'मङ्गलबार', 'बुधबार', 'बिहीबार', 'शुक्रबार', 'शनिबार'];
const ROUTINE_DAY_NP: Record<string, string> = {
  Sun: 'आइतबार', Mon: 'सोमबार', Tue: 'मङ्गलबार', Wed: 'बुधबार',
  Thu: 'बिहीबार', Fri: 'शुक्रबार', Sat: 'शनिबार',
};
const BELL_TYPES = ['START', 'PERIOD', 'BREAK', 'END', 'EMERGENCY', 'EXAM_START', 'EXAM_END', 'WARNING', 'CUSTOM'];
const SOUND_TYPES = ['NORMAL', 'PERIOD', 'BREAK', 'START', 'END', 'EMERGENCY', 'EXAM', 'CUSTOM'];
const NOTICE_TYPES = ['INFO', 'EVENT', 'EXAM', 'WARNING', 'URGENT'];
const HISTORY_TRIGGERS = ['AUTOMATIC', 'MANUAL', 'TEST', 'EMERGENCY'];
const HISTORY_STATUSES = ['PLAYED', 'SKIPPED_HOLIDAY', 'SKIPPED_WEEKEND', 'SKIPPED_INACTIVE', 'SKIPPED_DUPLICATE', 'FAILED', 'ERROR'];

const BELL_TYPE_EMOJI: Record<string, string> = {
  START: '🌅', PERIOD: '📚', BREAK: '☕', END: '🌇', EMERGENCY: '🚨',
  EXAM_START: '📝', EXAM_END: '📄', WARNING: '⚠️', CUSTOM: '✨',
};
const BELL_TYPE_TONE: Record<string, 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo'> = {
  START: 'emerald', PERIOD: 'sky', BREAK: 'amber', END: 'indigo', EMERGENCY: 'rose',
  EXAM_START: 'violet', EXAM_END: 'violet', WARNING: 'amber', CUSTOM: 'slate',
};
const TRIGGER_EMOJI: Record<string, string> = {
  AUTOMATIC: '⏰', MANUAL: '🎛', TEST: '🧪', EMERGENCY: '🚨',
};
const HIST_STATUS_STYLE: Record<string, { cls: string; emoji: string }> = {
  PLAYED: { cls: 'bg-emerald-50 text-emerald-700', emoji: '✅' },
  SKIPPED_HOLIDAY: { cls: 'bg-amber-50 text-amber-700', emoji: '🎉' },
  SKIPPED_WEEKEND: { cls: 'bg-amber-50 text-amber-700', emoji: '🌴' },
  SKIPPED_INACTIVE: { cls: 'bg-slate-100 text-slate-600', emoji: '😴' },
  SKIPPED_DUPLICATE: { cls: 'bg-slate-100 text-slate-600', emoji: '🔁' },
  FAILED: { cls: 'bg-rose-50 text-rose-600', emoji: '❌' },
  ERROR: { cls: 'bg-rose-50 text-rose-600', emoji: '🛑' },
};
const NOTICE_TONE: Record<string, 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo'> = {
  INFO: 'sky', EVENT: 'violet', EXAM: 'indigo', WARNING: 'amber', URGENT: 'rose',
};
const NOTICE_EMOJI: Record<string, string> = { INFO: 'ℹ️', EVENT: '🎉', EXAM: '📝', WARNING: '⚠️', URGENT: '🆘' };

const bellTone = (t: string) => BELL_TYPE_TONE[t] || 'slate';
const histStatusStyle = (s: string) => HIST_STATUS_STYLE[(s || '').toUpperCase()] || { cls: 'bg-slate-100 text-slate-600', emoji: '•' };

/* ------------------------------ pills ------------------------------ */

const PILL = 'px-3 py-1.5 rounded-xl text-xs font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed';
const PILL_SOFT = `${PILL} bg-white text-slate-500 border border-slate-100 hover:border-sky-200 hover:text-sky-600 hover:bg-sky-50/50`;
const PILL_SOFT_DANGER = `${PILL} bg-rose-50 text-rose-500 hover:bg-rose-100`;
const PILL_PRIMARY = `${PILL} bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95`;

type Tab = 'today' | 'schedule' | 'sounds' | 'special' | 'routine' | 'notices' | 'school' | 'settings' | 'history' | 'reports';

const TABS: { key: Tab; label: string; desc: string; emoji: string }[] = [
  { key: 'today', label: 'आज · Today', desc: "आजका घण्टाहरू", emoji: '📅' },
  { key: 'schedule', label: 'Schedules', desc: 'Bell timing rules', emoji: '🔔' },
  { key: 'sounds', label: 'Sounds', desc: 'Audio library', emoji: '🔊' },
  { key: 'special', label: 'Special', desc: 'Override schedules', emoji: '⭐' },
  { key: 'routine', label: 'Routine', desc: 'Class timetable', emoji: '📋' },
  { key: 'notices', label: 'Notices', desc: 'Announcement ticker', emoji: '📢' },
  { key: 'school', label: 'School', desc: 'Profile, days, holidays', emoji: '🏫' },
  { key: 'settings', label: 'Settings', desc: 'Engine preferences', emoji: '⚙️' },
  { key: 'history', label: 'History', desc: 'Execution log', emoji: '📜' },
  { key: 'reports', label: 'Reports', desc: 'Analytics & devices', emoji: '📊' },
];

const emptyForm: Partial<BellSchedule> = {
  name: '', bell_type: 'PERIOD', start_time: '10:00', end_time: '',
  days: [0, 1, 2, 3, 4], sound: null, duration: 5,
  is_active: true, priority: 0, remarks: '', special_schedule: null,
};

const norm = (r: any) => r?.data?.results ?? r?.data ?? [];

export default function DigitalBellPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'ADMIN' || user?.role === 'ACCOUNTANT';
  const [tab, setTab] = useState<Tab>('today');
  const [schoolName, setSchoolName] = useState('SCHOOL');
  const [profile, setProfile] = useState<Partial<SchoolProfile>>({});
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [workingDays, setWorkingDays] = useState<WorkingDay[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [sounds, setSounds] = useState<BellSound[]>([]);
  const [schedules, setSchedules] = useState<BellSchedule[]>([]);
  const [specials, setSpecials] = useState<SpecialSchedule[]>([]);
  const [settings, setSettings] = useState<BellSettings | null>(null);
  const [history, setHistory] = useState<BellExecutionLog[]>([]);
  const [notices, setNotices] = useState<BellNotice[]>([]);
  const [devices, setDevices] = useState<BellDevice[]>([]);
  const [report, setReport] = useState<BellReportSummary | null>(null);
  const [calendar, setCalendar] = useState<BellCalendarDay[]>([]);
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [histTrigger, setHistTrigger] = useState('');
  const [histStatus, setHistStatus] = useState('');
  const [schedSearch, setSchedSearch] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [copyTarget, setCopyTarget] = useState('');
  const [newNotice, setNewNotice] = useState({ title: '', message: '', notice_type: 'INFO', show_on_kiosk: true });
  const [newHoliday, setNewHoliday] = useState({ name: '', date: '' });
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BellSchedule | null>(null);
  const [form, setForm] = useState<Partial<BellSchedule>>({ ...emptyForm });
  const [uploading, setUploading] = useState(false);
  const [newSound, setNewSound] = useState({ name: '', sound_type: 'CUSTOM', default_duration: 5 });

  const engine = useDigitalBellEngine({ volume: settings?.master_volume ?? 80 });
  const { today, next, countdownSec, serverNow } = engine;

  const loadAll = async () => {
    try {
      const [snd, sch, sp, st, hist, prof, hol, wd, rou, nts, dev, cal] = await Promise.all([
        bellApi.sounds.list(), bellApi.schedules.list({ page_size: 200 }),
        bellApi.specials.list(), bellApi.settings.get(),
        bellApi.history({ page_size: 100 }), schoolSetup.getProfile().catch(() => null),
        schoolSetup.holidays.list().catch(() => null),
        schoolSetup.workingDays.list().catch(() => null),
        schoolSetup.routines({ page_size: 200 }).catch(() => null),
        bellApi.notices.list().catch(() => null),
        bellApi.devices.list().catch(() => null),
        bellApi.calendar(7).catch(() => null),
      ]);
      setSounds(norm(snd));
      setSchedules(norm(sch));
      setSpecials(norm(sp));
      setSettings((st as any).data);
      setHistory(norm(hist));
      const pname = (prof as any)?.data?.name;
      if (pname) setSchoolName(String(pname).toUpperCase());
      if ((prof as any)?.data) setProfile((prof as any).data);
      if (hol) setHolidays(norm(hol));
      if (wd) setWorkingDays(norm(wd));
      if (rou) setRoutines(norm(rou));
      if (nts) setNotices(norm(nts));
      if (dev) setDevices(norm(dev));
      if ((cal as any)?.data?.days) setCalendar((cal as any).data.days);
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Failed to load bell data');
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Register this browser as a bell device (heartbeat for Reports → Devices)
  useEffect(() => {
    let stop = false;
    const beat = () => {
      if (stop) return;
      bellApi.devices.heartbeat({
        device_id: getDeviceId(),
        name: `Browser — ${navigator.platform || 'web'}`,
        is_bell_device: engine.isBellDevice,
      }).catch(() => {});
    };
    beat();
    const iv = window.setInterval(beat, 60000);
    return () => { stop = true; window.clearInterval(iv); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine.isBellDevice]);

  const loadReport = async () => {
    try {
      const r = await bellApi.reports.summary(reportFrom || undefined, reportTo || undefined);
      setReport((r as any).data);
    } catch {
      toast.error('Report load failed');
    }
  };

  const downloadReportCsv = async () => {
    try {
      const name = await bellApi.reports.downloadCsv(reportFrom || undefined, reportTo || undefined);
      toast.success(`Downloaded ${name}`);
    } catch {
      toast.error('CSV download failed');
    }
  };

  const filteredHistory = useMemo(() => {
    return (history || []).filter((h) =>
      (!histTrigger || h.trigger_type === histTrigger) &&
      (!histStatus || h.status === histStatus));
  }, [history, histTrigger, histStatus]);

  const filteredSchedules = useMemo(() => {
    const q = schedSearch.trim().toLowerCase();
    const base = [...schedules].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
    if (!q) return base;
    return base.filter((s) => `${s.name} ${s.bell_type} ${s.start_time} ${s.remarks || ''}`.toLowerCase().includes(q));
  }, [schedules, schedSearch]);

  const kioskNotices = useMemo(
    () => (notices || []).filter((n) => n.is_active && n.show_on_kiosk),
    [notices]);

  // Server time passed → bell locked (nothing can be done with past bells).
  const nowSec = serverNow
    ? serverNow.getHours() * 3600 + serverNow.getMinutes() * 60 + serverNow.getSeconds()
    : null;
  const isPastTime = (t?: string | null): boolean => {
    if (!t || nowSec === null) return false;
    const [h = '0', m = '0', s = '0'] = t.split(':');
    return (Number(h) * 3600 + Number(m) * 60 + Number(s)) < nowSec;
  };

  const toggleSelect = (id: number) =>
    setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const doBulkToggle = async (on: boolean) => {
    if (!selected.length) return toast.error('Select at least one bell');
    await bellApi.bulkToggle(selected, on);
    toast.success(`${selected.length} bells ${on ? 'enabled' : 'disabled'}`);
    setSelected([]);
    const r = await bellApi.schedules.list({ page_size: 200 });
    setSchedules(norm(r));
    void engine.refresh();
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  };
  const openEdit = (s: BellSchedule) => {
    setEditing(s);
    setForm({
      name: s.name, bell_type: s.bell_type,
      start_time: (s.start_time || '').slice(0, 5), end_time: (s.end_time || '')?.slice(0, 5) || '',
      days: [...(s.days || [])], sound: s.sound, duration: s.duration,
      is_active: s.is_active, priority: s.priority, remarks: s.remarks,
      special_schedule: s.special_schedule,
    });
    setShowForm(true);
  };
  const saveSchedule = async () => {
    if (!form.name?.trim()) return toast.error('Bell name required');
    if (!form.start_time) return toast.error('Start time required');
    if (!form.days?.length) return toast.error('Select at least one day');
    if (!form.duration || form.duration <= 0) return toast.error('Duration must be positive');
    const payload: any = {
      name: form.name.trim(), bell_type: form.bell_type,
      start_time: form.start_time.length === 5 ? form.start_time + ':00' : form.start_time,
      end_time: form.end_time ? (form.end_time.length === 5 ? form.end_time + ':00' : form.end_time) : null,
      days: form.days, sound: form.sound || null, duration: Number(form.duration),
      is_active: !!form.is_active, priority: Number(form.priority || 0),
      remarks: form.remarks || '', special_schedule: form.special_schedule || null,
    };
    try {
      if (editing) await bellApi.schedules.update(editing.id, payload);
      else await bellApi.schedules.create(payload);
      toast.success('Bell schedule saved');
      setShowForm(false);
      const r = await bellApi.schedules.list({ page_size: 200 });
      setSchedules(norm(r));
      void engine.refresh();
    } catch (e: any) {
      const d = e?.response?.data;
      toast.error(typeof d === 'string' ? d : d?.start_time?.[0] || d?.detail || JSON.stringify(d) || 'Save failed');
    }
  };
  const delSchedule = async (id: number) => {
    if (!confirm('Delete this bell schedule?')) return;
    await bellApi.schedules.delete(id);
    toast.success('Deleted');
    setSchedules((s) => s.filter((x) => x.id !== id));
  };

  const toggleDay = (d: number) => {
    setForm((f) => {
      const cur = new Set(f.days || []);
      if (cur.has(d)) cur.delete(d);
      else cur.add(d);
      return { ...f, days: [...cur].sort() };
    });
  };

  const uploadSound = async (file: File | undefined) => {
    if (!file) return;
    if (!newSound.name.trim()) return toast.error('Sound name required');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('name', newSound.name.trim());
      fd.append('sound_type', newSound.sound_type);
      fd.append('default_duration', String(newSound.default_duration));
      fd.append('file', file);
      await bellApi.sounds.create(fd);
      toast.success('Sound uploaded');
      setNewSound({ name: '', sound_type: 'CUSTOM', default_duration: 5 });
      const r = await bellApi.sounds.list();
      setSounds(norm(r));
    } catch (e: any) {
      toast.error(e?.response?.data?.file?.[0] || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    try {
      const res = await bellApi.settings.update(settings);
      setSettings(res.data);
      toast.success('Bell settings saved');
      void engine.refresh();
    } catch (e: any) {
      toast.error('Settings save failed');
    }
  };

  const saveSchool = () => {
    schoolSetup.updateProfile({
      name: profile.name, nepali_name: profile.nepali_name, address: profile.address,
      phone: profile.phone, principal_name: profile.principal_name,
    }).then(() => {
      toast.success('School saved');
      if (profile.name) setSchoolName(profile.name.toUpperCase());
    });
  };

  const addNotice = () => {
    if (!newNotice.title.trim()) return toast.error('Title required');
    bellApi.notices.create(newNotice).then(() => {
      toast.success('Notice added');
      setNewNotice({ title: '', message: '', notice_type: 'INFO', show_on_kiosk: true });
      bellApi.notices.list().then((x) => setNotices(norm(x)));
    }).catch(() => toast.error('Add failed'));
  };

  const addHoliday = () => {
    if (!newHoliday.name || !newHoliday.date) return toast.error('Name + date required');
    schoolSetup.holidays.create({ name: newHoliday.name, date: newHoliday.date } as any).then(() => {
      toast.success('Holiday added');
      setNewHoliday({ name: '', date: '' });
      schoolSetup.holidays.list().then((x: any) => setHolidays(norm(x)));
      engine.refresh();
    }).catch(() => toast.error('Add failed'));
  };

  const generateFromRoutine = () => {
    bellApi.generateFromRoutine().then((r: any) => {
      toast.success(`${r.data.created} bells generated (${r.data.skipped} skipped)`);
      bellApi.schedules.list({ page_size: 200 }).then((x) => setSchedules(norm(x)));
      void engine.refresh();
    }).catch(() => toast.error('Generate failed'));
  };

  const copyToSpecial = () => {
    bellApi.copyToSpecial(selected, Number(copyTarget)).then((r: any) => {
      toast.success(`${r.data.created} bells copied`);
      setSelected([]);
      setCopyTarget('');
      bellApi.schedules.list({ page_size: 200 }).then((x) => setSchedules(norm(x)));
    }).catch(() => toast.error('Copy failed'));
  };

  const duplicateSchedule = (s: BellSchedule) => {
    bellApi.duplicate(s.id)
      .then(() => bellApi.schedules.list({ page_size: 200 }).then((x) => setSchedules(norm(x))))
      .then(() => toast.success('Duplicated (starts OFF)'));
  };

  const activeNow = settings?.is_enabled && engine.engineOn && engine.audioReady;

  const statusHint = !engine.audioReady
    ? 'Tap “Enable Digital Bell” (browser autoplay policy).'
    : !engine.engineOn
      ? 'Engine paused.'
      : settings?.is_enabled
        ? `Leader tab: ${engine.isLeader ? 'yes' : 'no'} • Bell device: ${engine.isBellDevice ? 'yes' : 'synced-only'}`
        : 'Disabled in settings.';

  const bellsToday = today?.bells || [];
  const playedToday = today?.played_ids || [];

  const tabCounts: Record<Tab, number | undefined> = {
    today: bellsToday.length, schedule: schedules.length, sounds: sounds.length,
    special: specials.length, routine: routines.length, notices: notices.length,
    school: workingDays.length, settings: undefined, history: history.length, reports: report?.total,
  };
  const tabCards: TabMeta[] = TABS.map(t => ({ ...t, count: tabCounts[t.key] }));

  const historyCounts = (fn: (h: BellExecutionLog) => boolean) => history.filter(fn).length;

  return (
    <div className="animate-fadeIn space-y-3.5 setup-cute-page">
      <PageHeader dense theme={theme} emoji="🔔" title={`Digital Bell — ${schoolName}`}
        subtitle="Schedule once — the system rings automatically on server time (Asia/Kathmandu) 🕒"
        badge={{ emoji: '🔔', value: schedules.length, label: 'Bell Schedules' }} />

      {/* global toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <a href="/digital-bell/display" target="_blank" rel="noreferrer"
          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-sky-600 border border-sky-100 hover:border-sky-300 hover:bg-sky-50 transition-all shadow-sm">
          🖥 Kiosk Display
        </a>
        {!engine.audioReady || !engine.engineOn ? (
          <button className={PILL_PRIMARY} onClick={engine.enableAudio}>🔊 Enable Digital Bell</button>
        ) : (
          <button className={PILL_SOFT} onClick={engine.disableEngine}>⏸ Disable Engine</button>
        )}
        <button className={PILL_SOFT} onClick={() => void (loadAll().then(() => engine.refresh()))}>↻ Sync Now</button>
        <div className="flex-1" />
        <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-100 hover:border-sky-200 transition-all cursor-pointer text-xs font-bold text-slate-600">
          <input type="checkbox" checked={engine.isBellDevice} className="w-3.5 h-3.5 accent-sky-500"
            onChange={(e) => engine.setBellDevice(e.target.checked)} />
          🔈 This PC plays audio
        </label>
      </div>

      {/* stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji={activeNow ? '🟢' : '🔴'} label="Bell Status"
          value={activeNow ? 'ACTIVE' : 'INACTIVE'} tint="bg-emerald-400" hint={statusHint} />
        <StatCard dense theme={theme} emoji="⏰" label="Server Time (नेपाली)"
          value={serverNow ? formatNpTime(serverNow) : '—'} tint="bg-sky-400"
          hint={serverNow ? formatBsFull(serverNow) : 'Syncing…'} />
        <StatCard dense theme={theme} emoji="🔔" label="Next Bell"
          value={next ? formatCountdownNp(countdownSec) : '—'} tint="bg-indigo-400"
          hint={next ? `${next.name} · ${formatBellTimeNp(next.start_time)}` : 'No more bells today'} />
        <StatCard dense theme={theme} emoji="📅" label="Today's Bells" value={bellsToday.length}
          tint="bg-violet-400" hint={`Played: ${playedToday.length}`} />
        <StatCard dense theme={theme} emoji="⭐" label="Special Today"
          value={today?.special_schedule ? today.special_schedule.name : '—'} tint="bg-amber-400"
          hint={today?.suppressed ? (today?.suppress_reason || 'Suppressed') : 'Normal schedule'} />
      </div>

      {engine.serverError && (
        <NoticeBar tone="rose" emoji="🔴">{engine.serverError}</NoticeBar>
      )}

      {engine.ringing && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-amber-50 to-rose-50 border border-amber-200/70 animate-pulse">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🔔 🔔 🔔</span>
            <span className="text-sm font-extrabold text-amber-800">{(engine.ringing as any).name} — BELL RINGING</span>
          </div>
          <button className={PILL_SOFT_DANGER} onClick={() => stopBellAudio()}>⏹ Stop Audio</button>
        </div>
      )}

      {kioskNotices.length > 0 && (
        <div className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-sm font-semibold shadow-lg shadow-sky-200/40">
          📢 {kioskNotices.map((n) => `${n.title}${n.message ? ' — ' + n.message : ''}`).join('   •   ')}
        </div>
      )}

      {/* quick actions */}
      <Panel className="px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">🎛 Quick Actions</span>
          <div className="flex-1" />
          <button className={PILL_SOFT} disabled={!next} onClick={() => next && void engine.testBell(next)}>🔊 Test Next</button>
          <button className={PILL_SOFT} disabled={!next}
            onClick={() => next && confirm(`Ring “${next.name}” now?`) && void engine.ringManual(next)}>🔔 Ring Next</button>
          {canManage && (
            <button className={PILL_SOFT_DANGER} onClick={() => confirm('Trigger EMERGENCY bell?') && void engine.emergency()}>🚨 Emergency</button>
          )}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400 font-medium">
          Today: {bellsToday.length} bells • Played: {playedToday.length}
          {engine.lastRungAt ? ` • Last: ${formatIsoNpTime(engine.lastRungAt)}` : ''}
        </p>
      </Panel>

      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
        tabs={tabCards} active={tab} onChange={k => setTab(k as Tab)} />

      {/* ========================= TODAY ========================= */}
      {tab === 'today' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="📅" title="आजका घण्टाहरू · Today's Bells"
            sub={`${serverNow ? formatBsFull(serverNow) : formatAdStrBs(today?.date)} — ${schoolName}`}
            right={<button className={PILL_SOFT} onClick={() => window.print()}>🖨 Print</button>} />

          <Panel>
            {!bellsToday.length ? (
              <EmptyState theme={theme} emoji="🔕" title="No bells scheduled today"
                hint={today?.suppressed
                  ? `Bells are suppressed: ${today?.suppress_reason}`
                  : 'Enjoy the quiet — or add a bell schedule to start ringing.'}
                actionLabel={canManage ? 'Go to Schedules' : undefined} onAction={canManage ? () => setTab('schedule') : undefined} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 आजका घण्टाहरू · Today's Bells</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Time</Th><Th>Bell</Th><Th>Type</Th>
                      <Th className="hidden sm:table-cell">Status</Th><Th align="right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {bellsToday.map((b) => {
                      const played = playedToday.includes(b.id);
                      const isNext = next?.id === b.id;
                      const past = !played && !isNext && isPastTime(b.start_time);
                      const locked = played || past;
                      const lockTitle = played ? 'बजिसक्यो — completed' : 'समय गइसक्यो';
                      return (
                        <Tr key={b.id} theme={theme}>
                          <td className="px-3 py-2.5">
                            <span className="font-mono text-xs font-bold text-slate-700">{formatBellTimeNp(b.start_time)}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">
                                {BELL_TYPE_EMOJI[b.bell_type] || '🔔'}
                              </span>
                              <span className="font-bold text-slate-700">{b.name}</span>
                              {isNext && <Badge tone="sky">next</Badge>}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge tone={bellTone(b.bell_type)}>{BELL_TYPE_EMOJI[b.bell_type] || '🔔'} {b.bell_type}</Badge>
                          </td>
                          <td className="px-3 py-2.5 hidden sm:table-cell">
                            {played ? <Badge tone="emerald">✓ Completed</Badge>
                              : isNext ? <Badge tone="sky">→ Next</Badge>
                                : past ? <Badge tone="amber">⏰ समय गयो</Badge>
                                  : <Badge tone="slate">Upcoming</Badge>}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              {locked ? (
                                <>
                                  <button className={PILL_SOFT} disabled title={lockTitle}>▶</button>
                                  <button className={PILL_SOFT} disabled title={lockTitle}>🔔</button>
                                </>
                              ) : (
                                <>
                                  <button className={PILL_SOFT} title="Preview sound"
                                    onClick={() => void playBellSound({ fileUrl: b.sound_file_url, bellType: b.bell_type, durationSec: 3, volume: settings?.master_volume ?? 80 })}>▶</button>
                                  <button className={PILL_SOFT} title="Ring now"
                                    onClick={() => confirm(`Ring “${b.name}” now?`) && void engine.ringManual(b)}>🔔</button>
                                </>
                              )}
                            </div>
                          </td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ======================== SCHEDULE ======================== */}
      {tab === 'schedule' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="🔔" title="Bell Schedules"
            sub={`${filteredSchedules.length} bells${selected.length ? ` • ${selected.length} selected` : ''}`}
            right={canManage ? <AddButton theme={theme} onClick={openCreate} label="New Bell" /> : undefined} />

          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={schedSearch} onChange={setSchedSearch} placeholder="Search by name, type, time…" />
            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1" />
                <button className={PILL_SOFT} disabled={!selected.length} onClick={() => void doBulkToggle(true)}>💚 Enable</button>
                <button className={PILL_SOFT} disabled={!selected.length} onClick={() => void doBulkToggle(false)}>⛔ Disable</button>
                <select className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 bg-white focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all max-w-[190px]"
                  value={copyTarget} onChange={(e) => setCopyTarget(e.target.value)}>
                  <option value="">⧉ Copy to special…</option>
                  {specials.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <button className={PILL_SOFT} disabled={!selected.length || !copyTarget} onClick={copyToSpecial}>⧉ Copy</button>
              </div>
            )}
          </div>

          <Panel>
            {!filteredSchedules.length ? (
              <EmptyState theme={theme} emoji="🔔" title={schedSearch ? 'No matching bells' : 'No bell schedules yet'}
                hint="Create a bell schedule and the engine will ring it automatically every day you pick."
                actionLabel={canManage ? 'New Bell' : undefined} onAction={canManage ? openCreate : undefined} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 आजका घण्टाहरू · Today's Bells</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      {canManage && <Th className="w-8" />}
                      <Th>Bell</Th><Th>Time</Th><Th>Type</Th>
                      <Th className="hidden md:table-cell">Days</Th>
                      <Th className="hidden xl:table-cell">Sound</Th>
                      <Th className="hidden xl:table-cell">Dur</Th>
                      <Th>Status</Th>
                      {canManage && <Th align="right">Actions</Th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSchedules.map((s) => (
                      <Tr key={s.id} theme={theme}>
                        {canManage && (
                          <td className="px-3 py-2.5">
                            <input type="checkbox" checked={selected.includes(s.id)} className="w-3.5 h-3.5 accent-sky-500 rounded"
                              onChange={() => toggleSelect(s.id)} />
                          </td>
                        )}
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">
                              {BELL_TYPE_EMOJI[s.bell_type] || '🔔'}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-700 truncate">{s.name}</p>
                              {s.special_name && <p className="text-[11px] text-indigo-500 font-semibold truncate">⭐ {s.special_name}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5"><span className="font-mono text-xs font-bold text-slate-600">{formatBellTimeNp(s.start_time)}</span></td>
                        <td className="px-3 py-2.5"><Badge tone={bellTone(s.bell_type)}>{s.bell_type}</Badge></td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-500 hidden md:table-cell">
                          {(s.days || []).map((d) => DAY_NAMES_NP[d]?.slice(0, 4)).join(', ') || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{s.sound_name || '—'}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{s.duration}s</td>
                        <td className="px-3 py-2.5"><StatusPill active={s.is_active} /></td>
                        {canManage && (
                          <td className="px-3 py-2.5">
                            <RowActions
                              extra={
                                <>
                                  <button className={PILL_SOFT} onClick={() => void engine.testBell(s)}>Test</button>
                                  <button className={PILL_SOFT} title="Duplicate" onClick={() => duplicateSchedule(s)}>⧉</button>
                                </>
                              }
                              onEdit={() => openEdit(s)}
                              onDelete={() => void delSchedule(s.id)} />
                          </td>
                        )}
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ========================= SOUNDS ========================= */}
      {tab === 'sounds' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="🔊" title="Bell Sounds" sub={`${sounds.length} sounds in the library`} />

          {canManage && (
            <Panel className="p-3">
              <GroupLabel emoji="🎵">Upload a new sound</GroupLabel>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="Sound name">
                  <input className={inp} value={newSound.name} placeholder="e.g. Main Gate Bell"
                    onChange={(e) => setNewSound({ ...newSound, name: e.target.value })} />
                </Field>
                <Field label="Type">
                  <select className={inp} value={newSound.sound_type}
                    onChange={(e) => setNewSound({ ...newSound, sound_type: e.target.value })}>
                    {SOUND_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
                <Field label="Duration (s)">
                  <input type="number" className={inp} value={newSound.default_duration}
                    onChange={(e) => setNewSound({ ...newSound, default_duration: Number(e.target.value) })} />
                </Field>
                <Field label="Audio file" hint=".mp3 / .wav / .ogg / .m4a / .webm">
                  <label className={`block text-center px-3 py-2.5 rounded-xl border border-dashed border-sky-200 bg-sky-50/50 text-xs font-bold text-sky-700 hover:bg-sky-50 cursor-pointer transition-colors ${uploading ? 'opacity-50' : ''}`}>
                    {uploading ? '⏳ Uploading…' : '🎵 Choose audio file'}
                    <input type="file" accept=".mp3,.wav,.ogg,.m4a,.webm" className="hidden" disabled={uploading}
                      onChange={(e) => void uploadSound(e.target.files?.[0])} />
                  </label>
                </Field>
              </div>
            </Panel>
          )}

          <Panel>
            {!sounds.length ? (
              <EmptyState theme={theme} emoji="🔊" title="No sounds yet"
                hint="Upload an audio file, or keep the built-in synthesised tones — they always work." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 आजका घण्टाहरू · Today's Bells</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Name</Th><Th>Type</Th><Th className="hidden md:table-cell">File</Th>
                      <Th>Preview</Th>{canManage && <Th align="right">Actions</Th>}
                    </tr>
                  </thead>
                  <tbody>
                    {sounds.map((s) => (
                      <Tr key={s.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🎵</span>
                            <span className="font-bold text-slate-700">{s.name}</span>
                            {s.is_default && <Badge tone="amber">★ default</Badge>}
                          </div>
                        </td>
                        <td className="px-3 py-2.5"><Badge tone="violet">{s.sound_type}</Badge></td>
                        <td className="px-3 py-2.5 text-xs hidden md:table-cell">
                          {s.file_url
                            ? <a className="text-sky-600 underline font-semibold" href={s.file_url} target="_blank" rel="noreferrer">file</a>
                            : <span className="text-slate-400">synthesized</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex gap-1.5">
                            <button className={PILL_SOFT} onClick={() => {
                              const a = sounds.find((x) => x.id === s.id);
                              if (a?.file_url) void playBellSound({ fileUrl: a.file_url, durationSec: 3, volume: settings?.master_volume ?? 80 });
                              else previewBell(a?.sound_type || 'PERIOD', settings?.master_volume ?? 80);
                            }}>▶ Play</button>
                            <button className={PILL_SOFT} onClick={() => stopBellAudio()}>⏹ Stop</button>
                          </div>
                        </td>
                        {canManage && (
                          <td className="px-3 py-2.5 text-right">
                            <button className={PILL_SOFT_DANGER} disabled={s.is_default}
                              onClick={() => bellApi.sounds.delete(s.id)
                                .then(() => setSounds((p) => p.filter((x) => x.id !== s.id)))
                                .catch(() => toast.error('Delete failed'))}>🗑 Del</button>
                          </td>
                        )}
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ========================= SPECIAL ======================== */}
      {tab === 'special' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="⭐" title="Special Schedules" sub={`${specials.length} special schedules defined`} />
          <NoticeBar tone="sky" emoji="💡">
            An active special schedule overrides the normal schedule (priority: higher wins).
          </NoticeBar>

          <Panel>
            {!specials.length ? (
              <EmptyState theme={theme} emoji="⭐" title="No special schedules"
                hint="Create one from Setup to run an exam-day or festival bell timetable." />
            ) : (
              <div className="divide-y divide-slate-50">
                {specials.map((sp) => (
                  <div key={sp.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 hover:bg-sky-50/50 transition-colors">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center shrink-0">⭐</span>
                    <div className="flex-1 min-w-[200px]">
                      <p className="text-sm font-bold text-slate-700">{sp.name}</p>
                      <p className="text-[11px] text-slate-400">
                        prio {sp.priority} • {sp.start_date ? formatAdStrBs(sp.start_date) : '…'} → {sp.end_date ? formatAdStrBs(sp.end_date) : '…'}
                        {sp.description ? ` • ${sp.description}` : ''}
                      </p>
                    </div>
                    {sp.is_active ? <Badge tone="emerald">● Active</Badge> : <Badge tone="slate">○ Off</Badge>}
                    {canManage && (
                      sp.is_active
                        ? <button className={PILL_SOFT} onClick={() => bellApi.specials.deactivate(sp.id).then(loadAll)}>⏸ Deactivate</button>
                        : <button className={PILL_PRIMARY} onClick={() => bellApi.specials.activate(sp.id).then(loadAll)}>▶ Activate</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ========================= ROUTINE ======================== */}
      {tab === 'routine' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="📋" title="Class Routine" sub={`${routines.length} routine entries (Setup → Routine)`} />

          <NoticeBar tone="amber" emoji="🛠">
            <b>Generate Bells</b> le period anusar bell schedule auto-banaunchha.
          </NoticeBar>

          {canManage && (
            <AddButton theme={theme} onClick={generateFromRoutine} label="Generate Bells from Routine" />
          )}

          <Panel>
            {!routines.length ? (
              <EmptyState theme={theme} emoji="📋" title="No routine found"
                hint="Setup → Routine मा बनाउनुहोस्, then generate bells in one click." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 आजका घण्टाहरू · Today's Bells</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Day</Th><Th>Slot</Th><Th>Class</Th><Th>Subject</Th>
                      <Th className="hidden lg:table-cell">Room</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {routines.slice(0, 200).map((r) => (
                      <Tr key={r.id} theme={theme}>
                        <td className="px-3 py-2.5"><Badge tone="sky">📅 {ROUTINE_DAY_NP[r.day] || r.day}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-500">{r.time_slot_name || `#${r.time_slot}`}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-700">
                          {r.class_room_name || r.class_room}{r.section_name ? ` (${r.section_name})` : ''}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500">{r.subject}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{r.room || '—'}</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          {routines.length > 200 && (
            <p className="text-[11px] text-slate-400 font-medium">Showing first 200 of {routines.length}.</p>
          )}
        </div>
      )}

      {/* ========================= NOTICES ======================== */}
      {tab === 'notices' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="📢" title="Notices" sub={`${notices.length} notices • ${kioskNotices.length} on the kiosk ticker`} />

          <NoticeBar tone="sky" emoji="📣">
            Ticker ON भएका notice हरू माथिको announcement strip + kiosk display मा देखिन्छन्।
          </NoticeBar>

          {canManage && (
            <Panel className="p-3">
              <GroupLabel emoji="➕">Add a new notice</GroupLabel>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                <Field label="Title" required>
                  <input className={inp} value={newNotice.title} placeholder="Assembly at 10 AM"
                    onChange={(e) => setNewNotice({ ...newNotice, title: e.target.value })} />
                </Field>
                <Field label="Type">
                  <select className={inp} value={newNotice.notice_type}
                    onChange={(e) => setNewNotice({ ...newNotice, notice_type: e.target.value })}>
                    {NOTICE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
                <Field label="Message">
                  <input className={inp} value={newNotice.message} placeholder="Details…"
                    onChange={(e) => setNewNotice({ ...newNotice, message: e.target.value })} />
                </Field>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-bold text-slate-600 transition-colors">
                    <input type="checkbox" checked={newNotice.show_on_kiosk} className="w-3.5 h-3.5 accent-sky-500"
                      onChange={(e) => setNewNotice({ ...newNotice, show_on_kiosk: e.target.checked })} />
                    🖥 Kiosk ticker
                  </label>
                  <AddButton theme={theme} onClick={addNotice} label="Add Notice" />
                </div>
              </div>
            </Panel>
          )}

          <Panel>
            {!notices.length ? (
              <EmptyState theme={theme} emoji="📢" title="No notices yet"
                hint="Announcements you add here appear on this page and the kiosk display." />
            ) : (
              <div className="divide-y divide-slate-50">
                {notices.map((n) => (
                  <div key={n.id} className="flex flex-wrap items-center gap-2.5 px-3 py-2.5 hover:bg-sky-50/50 transition-colors">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center shrink-0">
                      {NOTICE_EMOJI[n.notice_type] || 'ℹ️'}
                    </span>
                    <div className="flex-1 min-w-[220px]">
                      <p className="text-sm font-bold text-slate-700 flex items-center gap-2 flex-wrap">
                        {n.title}
                        <Badge tone={NOTICE_TONE[n.notice_type] || 'sky'}>{n.notice_type}</Badge>
                        {n.show_on_kiosk && <Badge tone="indigo">🖥 kiosk</Badge>}
                        {(n.start_date || n.end_date) && (
                          <span className="text-[11px] font-medium text-slate-400">
                            • {n.start_date ? formatAdStrBs(n.start_date) : '…'} → {n.end_date ? formatAdStrBs(n.end_date) : '…'}
                          </span>
                        )}
                      </p>
                      {n.message && <p className="text-[11px] text-slate-400">{n.message}</p>}
                    </div>
                    {n.is_active ? <Badge tone="emerald">● Live</Badge> : <Badge tone="slate">○ Off</Badge>}
                    {canManage && (
                      <>
                        <button className={PILL_SOFT}
                          onClick={() => bellApi.notices.update(n.id, { is_active: !n.is_active })
                            .then(() => bellApi.notices.list().then((x) => setNotices(norm(x))))}>
                          {n.is_active ? '🙈 Hide' : '👁 Show'}
                        </button>
                        <button className={PILL_SOFT_DANGER}
                          onClick={() => bellApi.notices.delete(n.id).then(() => setNotices((p) => p.filter((x) => x.id !== n.id)))}>🗑 Del</button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ========================= SCHOOL ========================= */}
      {tab === 'school' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="🏫" title="School Profile" sub={profile.name || schoolName} />

          <Panel className="p-3">
            <GroupLabel emoji="🏫">Profile details</GroupLabel>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="School Name"><input className={inp} disabled={!canManage} value={profile.name || ''}
                onChange={(e) => setProfile({ ...profile, name: e.target.value, nepali_name: autoNepali(profile.name || '', e.target.value, profile.nepali_name || '') })} /></Field>
              <Field label="Nepali Name"><input className={inp} disabled={!canManage} value={profile.nepali_name || ''}
                onChange={(e) => setProfile({ ...profile, nepali_name: e.target.value })} /></Field>
              <Field label="Address"><input className={inp} disabled={!canManage} value={profile.address || ''}
                onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></Field>
              <Field label="Phone"><input className={inp} disabled={!canManage} value={profile.phone || ''}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></Field>
              <Field label="Principal"><input className={inp} disabled={!canManage} value={profile.principal_name || ''}
                onChange={(e) => setProfile({ ...profile, principal_name: e.target.value })} /></Field>
            </div>
            {canManage && <div className="mt-3"><AddButton theme={theme} onClick={saveSchool} label="Save School" /></div>}
          </Panel>

          <Panel className="p-3">
            <GroupLabel emoji="📆">Working Days (Nepal default: Sun–Fri)</GroupLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              {workingDays.map((w) => (
                <label key={w.id}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-all ${
                    w.is_working ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                      : 'bg-white border-slate-100 text-slate-400 hover:border-slate-200'}`}>
                  <input type="checkbox" disabled={!canManage} checked={w.is_working} className="w-3.5 h-3.5 accent-emerald-500"
                    onChange={(e) => {
                      const v = e.target.checked;
                      setWorkingDays((p) => p.map((x) => (x.id === w.id ? { ...x, is_working: v } : x)));
                      schoolSetup.workingDays.update(w.id, { is_working: v }).then(() => engine.refresh());
                    }} />
                  <span className="text-xs font-bold">{DAY_NAMES_NP[w.day_number] || w.day_name}</span>
                  <span className="text-[10px] font-semibold">{w.is_working ? '' : '(holiday — bell OFF)'}</span>
                </label>
              ))}
            </div>
          </Panel>

          <Panel className="p-3">
            <GroupLabel emoji="🎉">Holidays (bell auto-OFF)</GroupLabel>
            {canManage && (
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <Field label="Name"><input className={inp} value={newHoliday.name} placeholder="Dashain"
                  onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })} /></Field>
                <Field label="Date (BS)">
                  <NepaliCalendarPicker value={newHoliday.date ? adToBs(newHoliday.date) : ''}
                    onChange={(bs) => setNewHoliday({ ...newHoliday, date: bsToAd(bs) })} />
                </Field>
                <AddButton theme={theme} onClick={addHoliday} label="Add Holiday" />
              </div>
            )}
            <div className="mt-3 space-y-1.5">
              {!holidays.length ? (
                <p className="text-xs text-slate-400 font-medium py-2">No holidays added — bells will ring every day. 🌼</p>
              ) : holidays.map((h) => (
                <div key={h.id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-100 hover:border-sky-100 transition-colors">
                  <span className="text-sm">🎉</span>
                  <span className="flex-1 text-xs text-slate-600">
                    {formatAdStrBs(h.date)}{h.date_bs ? ` (${h.date_bs})` : ''} — <b className="text-slate-700">{h.name}</b>
                  </span>
                  {canManage && (
                    <button className={PILL_SOFT_DANGER}
                      onClick={() => schoolSetup.holidays.delete(h.id).then(() => setHolidays((p) => p.filter((x) => x.id !== h.id)))}>🗑 Del</button>
                  )}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* ======================== SETTINGS ======================= */}
      {tab === 'settings' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="⚙️" title="Bell Settings" sub="Engine, volume and playback preferences" />
          {!settings ? (
            <Panel><LoadingState theme={theme} label="Loading bell settings…" /></Panel>
          ) : (
            <>
              <Panel className="p-3">
                <GroupLabel emoji="🔧">Toggles</GroupLabel>
                <div className={`mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${canManage ? '' : 'pointer-events-none opacity-60'}`}>
                  <ToggleRow checked={settings.is_enabled} onChange={(v) => setSettings({ ...settings, is_enabled: v })}
                    title="🔔 Digital Bell Enabled" sub="Master switch for the whole school" />
                  <ToggleRow checked={settings.auto_start} onChange={(v) => setSettings({ ...settings, auto_start: v })}
                    title="▶️ Auto Start" sub="Start ringing automatically when the page opens" />
                  <ToggleRow checked={settings.allow_duplicate_time} onChange={(v) => setSettings({ ...settings, allow_duplicate_time: v })}
                    title="⏱ Allow duplicate time" sub="Two bells may share the same minute" />
                  <ToggleRow checked={settings.require_bell_device} onChange={(v) => setSettings({ ...settings, require_bell_device: v })}
                    title="🖥 Only bell devices play" sub="Others stay synced but silent" />
                </div>
              </Panel>

              <Panel className="p-3">
                <GroupLabel emoji="🎚">Values</GroupLabel>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Field label="Master Volume (0-100)">
                    <input type="number" min={0} max={100} className={inp} disabled={!canManage} value={settings.master_volume}
                      onChange={(e) => setSettings({ ...settings, master_volume: Number(e.target.value) })} />
                  </Field>
                  <Field label="Default Duration (s)">
                    <input type="number" className={inp} disabled={!canManage} value={settings.default_duration}
                      onChange={(e) => setSettings({ ...settings, default_duration: Number(e.target.value) })} />
                  </Field>
                  <Field label="Default Sound">
                    <select className={inp} disabled={!canManage} value={settings.default_sound ?? ''}
                      onChange={(e) => setSettings({ ...settings, default_sound: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">—</option>
                      {sounds.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Timezone">
                    <input className={inp} disabled={!canManage} value={settings.timezone}
                      onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} />
                  </Field>
                </div>
                {canManage && <div className="mt-3"><AddButton theme={theme} onClick={saveSettings} label="Save Settings" /></div>}
              </Panel>
            </>
          )}
        </div>
      )}

      {/* ========================= HISTORY ======================= */}
      {tab === 'history' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="📜" title="Execution History" sub={`${filteredHistory.length} rows`}
            right={
              <div className="flex items-center gap-2">
                <button className={PILL_SOFT} onClick={() => void downloadReportCsv()}>⬇ CSV Export</button>
                {canManage && (
                  <button className={PILL_SOFT_DANGER} onClick={() => confirm('Delete ALL history? This cannot be undone.')
                    && bellApi.clearHistory().then(() => { toast.success('History cleared'); setHistory([]); })}>🗑 Clear</button>
                )}
              </div>
            } />

          <div className="flex flex-wrap items-center gap-3">
            <Chips theme={theme} value={histTrigger} onChange={setHistTrigger} items={[
              { key: '', label: '🌈 All triggers' },
              ...HISTORY_TRIGGERS.map(t => ({
                key: t, label: `${TRIGGER_EMOJI[t] || '🔔'} ${t}`,
                count: historyCounts(h => h.trigger_type === t),
              })),
            ]} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Chips theme={theme} value={histStatus} onChange={setHistStatus} items={[
              { key: '', label: '🌈 All statuses' },
              ...HISTORY_STATUSES.map(s => ({
                key: s, label: `${histStatusStyle(s).emoji} ${s.replace(/_/g, ' ')}`,
                count: historyCounts(h => h.status === s),
              })),
            ]} />
          </div>

          <Panel>
            {!filteredHistory.length ? (
              <EmptyState theme={theme} emoji="📜" title="No history rows"
                hint="Bell executions are logged here as they ring — automatic, manual, test or emergency." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 आजका घण्टाहरू · Today's Bells</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Bell</Th><Th>Scheduled</Th><Th className="hidden md:table-cell">Triggered</Th>
                      <Th>Type</Th><Th>Status</Th><Th className="hidden xl:table-cell">Sound</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.slice(0, 300).map((h) => (
                      <Tr key={h.id} theme={theme}>
                        <td className="px-3 py-2.5 font-bold text-slate-700">{h.bell_name}</td>
                        <td className="px-3 py-2.5"><span className="font-mono text-xs text-slate-600">{formatBellTimeNp(h.scheduled_time)}</span></td>
                        <td className="px-3 py-2.5 text-[11px] text-slate-400 hidden md:table-cell">{formatIsoBsTime(h.triggered_at)}</td>
                        <td className="px-3 py-2.5">
                          <Badge tone="sky">{TRIGGER_EMOJI[h.trigger_type] || '🔔'} {h.trigger_type}</Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${histStatusStyle(h.status).cls}`}>
                            {histStatusStyle(h.status).emoji} {(h.status || '—').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{h.sound_name || '—'}</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          {filteredHistory.length > 300 && (
            <p className="text-[11px] text-slate-400 font-medium">Showing latest 300 — use CSV export for full data.</p>
          )}
        </div>
      )}

      {/* ========================= REPORTS ======================= */}
      {tab === 'reports' && (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="📊" title="Reports & Analytics" sub="Ring summary, calendar preview and bell devices" />

          <Panel className="p-3">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="From (BS)">
                <NepaliCalendarPicker value={reportFrom ? adToBs(reportFrom) : ''} onChange={(bs) => setReportFrom(bsToAd(bs))} />
              </Field>
              <Field label="To (BS)">
                <NepaliCalendarPicker value={reportTo ? adToBs(reportTo) : ''} onChange={(bs) => setReportTo(bsToAd(bs))} />
              </Field>
              <AddButton theme={theme} onClick={loadReport} label="Load Report" />
              <button className={PILL_SOFT} onClick={() => void downloadReportCsv()}>⬇ CSV</button>
            </div>
          </Panel>

          {report ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <StatCard theme={theme} emoji="🔔" label="Total Rings" value={report.total} tint="bg-sky-400"
                  hint={`${formatAdStrBs(report.from)} → ${formatAdStrBs(report.to)}`} />
                <Panel className="p-3">
                  <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">🎛 By Trigger</p>
                  <div className="space-y-1">
                    {report.by_trigger.map((t) => (
                      <div key={t.trigger_type} className="flex justify-between text-xs">
                        <span className="text-slate-500 font-semibold">{TRIGGER_EMOJI[t.trigger_type] || '🔔'} {t.trigger_type}</span>
                        <b className="text-slate-800">{t.count}</b>
                      </div>
                    ))}
                  </div>
                </Panel>
                <Panel className="p-3">
                  <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">🧾 By Status</p>
                  <div className="space-y-1">
                    {report.by_status.map((t) => (
                      <div key={t.status} className="flex justify-between text-xs">
                        <span className="text-slate-500 font-semibold">{histStatusStyle(t.status).emoji} {t.status.replace(/_/g, ' ')}</span>
                        <b className="text-slate-800">{t.count}</b>
                      </div>
                    ))}
                  </div>
                </Panel>
              </div>

              <Panel>
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 आजका घण्टाहरू · Today's Bells</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr><Th>Date</Th><Th align="right">Rings</Th></tr>
                    </thead>
                    <tbody>
                      {report.per_day.map((d) => (
                        <Tr key={d.execution_date} theme={theme}>
                          <td className="px-3 py-2.5 text-xs text-slate-600">{formatAdStrBs(d.execution_date)}</td>
                          <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-sky-600">{d.total}</span></td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </>
          ) : (
            <Panel>
              <EmptyState theme={theme} emoji="📊" title="No report loaded yet"
                hint="Pick a date range and press Load Report (default: last 30 days)." />
            </Panel>
          )}

          <div className="space-y-2.5">
            <SectionTitle emoji="🗓️" title="7-Day Calendar Preview" sub={`${calendar.length} days ahead`} />
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {calendar.map((d) => (
                <div key={d.date}
                  className={`min-w-[190px] rounded-2xl border p-3 shadow-sm ${
                    d.bell_off ? 'bg-rose-50/70 border-rose-100' : 'bg-emerald-50/70 border-emerald-100'}`}>
                  <p className="text-xs font-extrabold text-slate-700">{formatAdStrBs(d.date)}</p>
                  <p className="text-[10px] text-slate-400 font-semibold">({weekdayNp(d.weekday)})</p>
                  <p className="mt-1 text-[11px] font-bold">
                    {d.bell_off
                      ? <span className="text-rose-600">🔴 OFF{d.holiday_name ? ` — ${d.holiday_name}` : d.is_working_day ? '' : ' — non-working'}</span>
                      : <span className="text-emerald-600">🟢 {d.bells.length} bells</span>}
                  </p>
                  <div className="mt-1 space-y-0.5">
                    {d.bells.slice(0, 5).map((b) => (
                      <p key={b.id} className="text-[10px] text-slate-500 font-medium truncate">
                        {BELL_TYPE_EMOJI[b.bell_type] || '🔔'} {formatBellTimeNp(b.start_time)} {b.name}
                      </p>
                    ))}
                    {d.bells.length > 5 && <p className="text-[10px] text-slate-400 font-semibold">+{d.bells.length - 5} more</p>}
                  </div>
                </div>
              ))}
              {!calendar.length && (
                <p className="text-xs text-slate-400 font-medium py-4">Calendar preview not available right now. 📅</p>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <SectionTitle emoji="🖥️" title="Bell Devices" sub={`${devices.length} devices reported`} />
            <Panel>
              {!devices.length ? (
                <EmptyState theme={theme} emoji="🖥️" title="No devices reported yet"
                  hint="Open this page on a PC to register it as a bell device." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 आजका घण्टाहरू · Today's Bells</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Device</Th><Th className="hidden sm:table-cell">Location</Th>
                        <Th>Bell device?</Th><Th className="hidden md:table-cell">Last seen</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {devices.map((d) => (
                        <Tr key={d.device_id} theme={theme}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-slate-100 to-sky-100 flex items-center justify-center text-sm shrink-0">🖥️</span>
                              <span className="font-bold text-slate-700">{d.name || d.device_id}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden sm:table-cell">{d.location || '—'}</td>
                          <td className="px-3 py-2.5">{d.is_bell_device ? <Badge tone="emerald">🔔 yes</Badge> : <Badge tone="slate">synced only</Badge>}</td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-400 hidden md:table-cell">
                            {d.last_seen ? formatIsoBsTime(d.last_seen) : 'never'}
                          </td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      {/* ========================== MODAL ========================= */}
      {showForm && (
        <Modal wide theme={theme} emoji={editing ? '✏️' : '🔔'}
          title={editing ? `Edit Bell — ${editing.name}` : 'New Bell Schedule'}
          subtitle="Times follow server time (Asia/Kathmandu) · picked days repeat weekly"
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={saveSchedule}
            submitLabel={editing ? 'Save Changes' : 'Create Bell'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Bell Name" required>
                <input className={inp} value={form.name || ''} placeholder="Period 1" onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Bell Type">
                <select className={inp} value={form.bell_type} onChange={(e) => setForm({ ...form, bell_type: e.target.value as any })}>
                  {BELL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="Start Time" required>
                <input type="time" className={inp} value={form.start_time || ''} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
              </Field>
              <Field label="End Time (optional)">
                <input type="time" className={inp} value={form.end_time || ''} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
              </Field>
              <Field label="Sound">
                <select className={inp} value={form.sound ?? ''} onChange={(e) => setForm({ ...form, sound: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">—</option>
                  {sounds.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Duration (sec)">
                <select className={inp} value={String(form.duration)} onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })}>
                  <option value="3">3 sec</option>
                  <option value="5">5 sec</option>
                  <option value="10">10 sec</option>
                  <option value="15">15 sec</option>
                </select>
              </Field>
              <Field label="Priority" hint="Higher priority wins when bells clash.">
                <input type="number" className={inp} value={form.priority ?? 0} onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })} />
              </Field>
              <Field label="Special Schedule (optional)">
                <select className={inp} value={form.special_schedule ?? ''} onChange={(e) => setForm({ ...form, special_schedule: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Normal schedule</option>
                  {specials.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
            </div>

            <div>
              <Field label="Days" required hint="Pick the weekdays this bell should ring.">
                <div className="flex flex-wrap gap-2">
                  {DAY_NAMES_NP.map((d, i) => {
                    const on = (form.days || []).includes(i);
                    return (
                      <label key={d}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition-all ${
                          on ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white border-transparent shadow-md shadow-sky-200/50'
                            : 'bg-white text-slate-500 border-slate-100 hover:border-sky-200'}`}>
                        <input type="checkbox" className="hidden" checked={on} onChange={() => toggleDay(i)} />
                        {on ? '✅' : '⭕'} {d}
                      </label>
                    );
                  })}
                </div>
              </Field>
            </div>

            <Field label="Remarks">
              <input className={inp} value={form.remarks || ''} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
            </Field>

            <ToggleRow checked={!!form.is_active} onChange={(v) => setForm({ ...form, is_active: v })}
              title="🔔 Active" sub="This bell will ring automatically on the selected days" />
          </div>
        </Modal>
      )}
    </div>
  );
}
