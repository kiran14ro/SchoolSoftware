import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { bellApi } from '../api';
import type { BellSchedule, BellTodayResponse } from '../types';
import { playBellSound, stopBellAudio, unlockBellAudio } from '../utils/bellAudio';
import { getLocalDateString } from '../utils/nepaliDate';

const LS_PLAYED_PREFIX = 'digital-bell-played:';
const LS_LEADER = 'digital-bell-leader';
const LS_DEVICE = 'digital-bell-device-id';
const LS_DEVICE_ENABLED = 'digital-bell-this-device-enabled';

export function getDeviceId(): string {
  let id = localStorage.getItem(LS_DEVICE);
  if (!id) {
    id = `dev-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem(LS_DEVICE, id);
  }
  return id;
}

function playedKey(dateStr: string, id: number) {
  return `${LS_PLAYED_PREFIX}${dateStr}:${id}`;
}
function markPlayed(dateStr: string, id: number) {
  try {
    localStorage.setItem(playedKey(dateStr, id), String(Date.now()));
  } catch { /* noop */ }
}
function wasPlayed(dateStr: string, id: number) {
  try {
    return !!localStorage.getItem(playedKey(dateStr, id));
  } catch {
    return false;
  }
}

function toSec(t: string): number {
  const [h = '0', m = '0', s = '0'] = t.split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

export interface BellEngineState {
  audioReady: boolean;
  engineOn: boolean;
  serverNow: Date | null;
  offsetMs: number;
  today: BellTodayResponse | null;
  next: BellSchedule | null;
  countdownSec: number | null;
  ringing: BellSchedule | { name: string } | null;
  lastRungAt: string | null;
  serverError: string | null;
  isLeader: boolean;
  isBellDevice: boolean;
  enableAudio: () => void;
  disableEngine: () => void;
  enableEngine: () => void;
  setBellDevice: (v: boolean) => void;
  ringManual: (s: BellSchedule) => Promise<void>;
  testBell: (s?: BellSchedule, soundName?: string) => Promise<void>;
  emergency: () => Promise<void>;
  refresh: () => Promise<void>;
}

export function useDigitalBellEngine(opts?: { volume?: number; autoStart?: boolean }): BellEngineState {
  const [audioReady, setAudioReady] = useState(false);
  const [engineOn, setEngineOn] = useState(() => {
    try {
      return localStorage.getItem('digital-bell-engine-on') !== '0';
    } catch {
      return true;
    }
  });
  const [offsetMs, setOffsetMs] = useState(0);
  const [serverNow, setServerNow] = useState<Date | null>(null);
  const [today, setToday] = useState<BellTodayResponse | null>(null);
  const [ringing, setRinging] = useState<BellSchedule | { name: string } | null>(null);
  const [lastRungAt, setLastRungAt] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isLeader, setIsLeader] = useState(false);
  const [isBellDevice, setIsBellDevice] = useState(() => {
    try {
      return localStorage.getItem(LS_DEVICE_ENABLED) === '1';
    } catch {
      return false;
    }
  });
  const [bellSettings, setBellSettings] = useState<{ require_bell_device: boolean } | null>(null);
  const tabId = useRef(`tab-${Math.random().toString(36).slice(2)}`);
  const nowRef = useRef<Date | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const todayRef = useRef<BellTodayResponse | null>(null);
  const engineOnRef = useRef(engineOn);
  const audioReadyRef = useRef(audioReady);
  const leaderRef = useRef(false);
  const deviceRef = useRef(isBellDevice);
  const volumeRef = useRef(opts?.volume ?? 80);
  todayRef.current = today;
  nowRef.current = serverNow;
  engineOnRef.current = engineOn;
  audioReadyRef.current = audioReady;
  leaderRef.current = isLeader;
  deviceRef.current = isBellDevice;
  if (opts?.volume) volumeRef.current = opts.volume;

  // BroadcastChannel: followers learn about rings without double audio
  useEffect(() => {
    try {
      const bc = new BroadcastChannel('school-digital-bell');
      bcRef.current = bc;
      bc.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'BELL_RANG' && msg.date && msg.scheduleId) {
          markPlayed(msg.date, msg.scheduleId);
          setLastRungAt(new Date().toISOString());
          // followers show ringing banner briefly but DO NOT play audio
          if (!leaderRef.current || !deviceRef.current) {
            setRinging({ name: msg.name || 'Bell' });
            window.setTimeout(() => setRinging((r) => (r && (r as any).name === msg.name ? null : r)), 8000);
          }
          // refresh today to update played/next
          void refreshToday();
        }
      };
    } catch {
      bcRef.current = null;
    }
    return () => {
      try {
        bcRef.current?.close();
      } catch { /* noop */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leader election via localStorage heartbeat
  useEffect(() => {
    const beat = () => {
      try {
        const raw = localStorage.getItem(LS_LEADER);
        const now = Date.now();
        if (!raw) {
          localStorage.setItem(LS_LEADER, JSON.stringify({ id: tabId.current, ts: now }));
          setIsLeader(true);
          return;
        }
        const cur = JSON.parse(raw);
        if (cur.id === tabId.current || now - cur.ts > 5000) {
          localStorage.setItem(LS_LEADER, JSON.stringify({ id: tabId.current, ts: now }));
          setIsLeader(true);
        } else {
          setIsLeader(false);
        }
      } catch {
        setIsLeader(true);
      }
    };
    beat();
    const iv = window.setInterval(beat, 2000);
    const onStorage = (e: StorageEvent) => {
      if (e.key === LS_LEADER) beat();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(iv);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const syncServerTime = useCallback(async () => {
    try {
      const before = Date.now();
      const res = await bellApi.serverTime();
      const after = Date.now();
      const d = res.data as any;
      const serverMs = new Date(d.server_time).getTime() || (d.timestamp * 1000);
      const rtt = (after - before) / 2;
      setOffsetMs(serverMs + rtt - after);
      setServerError(null);
    } catch (e: any) {
      setServerError('Server disconnected — retrying…');
    }
  }, []);

  const refreshToday = useCallback(async () => {
    try {
      const res = await bellApi.today();
      setToday(res.data);
      setServerError(null);
      const d = res.data as BellTodayResponse;
      (d.played_ids || []).forEach((id) => markPlayed(d.date, id));
    } catch (e: any) {
      setServerError('Server disconnected — retrying…');
    }
  }, []);

  const refresh = useCallback(async () => {
    await Promise.all([
      syncServerTime(),
      refreshToday(),
      bellApi.settings.get().then((r: any) => setBellSettings(r.data)).catch(() => {}),
    ]);
  }, [syncServerTime, refreshToday]);

  // initial + periodic sync + autoplay-policy auto-enable on first gesture
  useEffect(() => {
    void refresh();
    const autoEnable = () => {
      unlockBellAudio();
      setAudioReady(true);
      setEngineOn(true);
      try { localStorage.setItem('digital-bell-engine-on', '1'); } catch { /* noop */ }
    };
    try {
      if (unlockBellAudio()) setAudioReady(true);
    } catch { /* noop */ }
    window.addEventListener('pointerdown', autoEnable);
    window.addEventListener('keydown', autoEnable);
    window.addEventListener('touchstart', autoEnable);
    const iv = window.setInterval(() => {
      void syncServerTime();
    }, 60000);
    const iv2 = window.setInterval(() => {
      void refreshToday();
    }, 60000);
    return () => {
      window.clearInterval(iv);
      window.clearInterval(iv2);
      window.removeEventListener('pointerdown', autoEnable);
      window.removeEventListener('keydown', autoEnable);
      window.removeEventListener('touchstart', autoEnable);
    };
  }, [refresh, refreshToday, syncServerTime]);

  // ticking clock (server-based)
  useEffect(() => {
    const iv = window.setInterval(() => {
      setServerNow(new Date(Date.now() + offsetMs));
    }, 500);
    setServerNow(new Date(Date.now() + offsetMs));
    return () => window.clearInterval(iv);
  }, [offsetMs]);

  const { next, countdownSec } = useMemo(() => {
    const t = todayRef.current;
    const now = serverNow;
    if (!t || !now) return { next: (t?.next as BellSchedule) ?? null, countdownSec: null };
    // compute next from today's bells + played (server authoritative, local mirror)
    const pad = (n: number) => String(n).padStart(2, '0');
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    let best: BellSchedule | null = null;
    let bestSec: number | null = null;
    for (const b of t.bells || []) {
      if (wasPlayed(t.date, b.id)) continue;
      const s = toSec(b.start_time);
      if (s >= nowSec && (bestSec === null || s < bestSec)) {
        best = b;
        bestSec = s;
      }
    }
    const serverNext = (t.next as BellSchedule) ?? null;
    // prefer locally computed (accounts for local played marks); fallback server
    const chosen = best ?? (serverNext && !wasPlayed(t.date, serverNext.id) ? serverNext : best);
    if (!chosen || bestSec === null) {
      // countdown unknown when all played
      return { next: null, countdownSec: null };
    }
    return { next: chosen, countdownSec: Math.max(0, bestSec - nowSec) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverNow, today]);

  // auto-trigger check (leader + bell-device + audio unlocked + engine on)
  useEffect(() => {
    if (!engineOn || !audioReady || !serverNow || !today) return;
    if (!isLeader) return;
    // Bell-device gating: when the school requires a dedicated bell device,
    // non-bell devices stay in synced-only mode and never claim/ring.
    if (bellSettings?.require_bell_device && !deviceRef.current) return;
    const t = todayRef.current;
    if (!t || t.suppressed) return;
    const pad = (n: number) => String(n).padStart(2, '0');
    const cur = `${pad(serverNow.getHours())}:${pad(serverNow.getMinutes())}:${pad(serverNow.getSeconds())}`;
    const candidates = (t.bells || []).filter((b) => b.start_time === cur);
    if (!candidates.length) return;
    candidates.sort((a, b) => (b.priority - a.priority));
    const bell = candidates[0];
    if (wasPlayed(t.date, bell.id)) return;
    markPlayed(t.date, bell.id); // local optimistic lock (refresh-proof)
    void (async () => {
      try {
        const res = await bellApi.claim({ schedule_id: bell.id, device_id: getDeviceId(), trigger_type: 'AUTOMATIC' });
        if (!res.data?.claimed) {
          return; // duplicate / suppressed server-side
        }
      } catch {
        return; // on network error: do NOT ring (server authoritative)
      }
      try {
        setRinging(bell);
        await playBellSound({
          fileUrl: bell.sound_file_url,
          bellType: bell.bell_type,
          soundName: bell.sound_name,
          durationSec: bell.duration || 5,
          volume: volumeRef.current,
        });
        setLastRungAt(new Date().toISOString());
        try {
          bcRef.current?.postMessage({ type: 'BELL_RANG', scheduleId: bell.id, date: t.date, name: bell.name });
        } catch { /* noop */ }
      } finally {
        window.setTimeout(() => setRinging(null), 10000);
        void refreshToday();
      }
    })();
  }, [serverNow, engineOn, audioReady, today, isLeader, isBellDevice, bellSettings, refreshToday]);

  const enableAudio = useCallback(() => {
    unlockBellAudio();
    setAudioReady(true);
    setEngineOn(true);
    try {
      localStorage.setItem('digital-bell-engine-on', '1');
    } catch { /* noop */ }
  }, []);

  const disableEngine = useCallback(() => {
    setEngineOn(false);
    stopBellAudio();
    try {
      localStorage.setItem('digital-bell-engine-on', '0');
    } catch { /* noop */ }
  }, []);

  const enableEngine = useCallback(() => {
    setEngineOn(true);
    try {
      localStorage.setItem('digital-bell-engine-on', '1');
    } catch { /* noop */ }
  }, []);

  const setBellDevice = useCallback((v: boolean) => {
    setIsBellDevice(v);
    try {
      localStorage.setItem(LS_DEVICE_ENABLED, v ? '1' : '0');
    } catch { /* noop */ }
  }, []);

  const ringManual = useCallback(async (s: BellSchedule) => {
    const dateKey = todayRef.current?.date || getLocalDateString();
    if (wasPlayed(dateKey, s.id)) {
      toast.error('यो घण्टी आज बजिसक्यो — completed bells cannot ring again');
      return;
    }
    const now = nowRef.current;
    if (now && s.start_time) {
      const [hh = '0', mm = '0', ss = '0'] = s.start_time.split(':');
      const bellSec = Number(hh) * 3600 + Number(mm) * 60 + Number(ss);
      const curSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      if (bellSec < curSec) {
        toast.error('यो घण्टीको समय गइसक्यो — past bells cannot ring');
        return;
      }
    }
    unlockBellAudio();
    try {
      const res = await bellApi.ring({ schedule_id: s.id, device_id: getDeviceId() });
      void res;
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Ring failed');
      return;
    }
    markPlayed(todayRef.current?.date || getLocalDateString(), s.id);
    setRinging(s);
    await playBellSound({
      fileUrl: s.sound_file_url, bellType: s.bell_type, durationSec: s.duration || 5, volume: volumeRef.current,
    });
    setLastRungAt(new Date().toISOString());
    try {
      bcRef.current?.postMessage({ type: 'BELL_RANG', scheduleId: s.id, date: todayRef.current?.date, name: s.name });
    } catch { /* noop */ }
    window.setTimeout(() => setRinging(null), 10000);
    void refreshToday();
  }, [refreshToday]);

  const testBell = useCallback(async (s?: BellSchedule, soundName?: string) => {
    unlockBellAudio();
    try {
      await bellApi.test({ schedule_id: s?.id, sound_name: soundName, device_id: getDeviceId() });
    } catch { /* noop */ }
    setRinging(s ?? { name: soundName || 'Test Bell' });
    await playBellSound({
      fileUrl: s?.sound_file_url, bellType: s?.bell_type || 'PERIOD',
      durationSec: s?.duration || 3, volume: volumeRef.current,
    });
    window.setTimeout(() => setRinging(null), 8000);
    void refreshToday();
  }, [refreshToday]);

  const emergency = useCallback(async () => {
    unlockBellAudio();
    try {
      await bellApi.emergency({ device_id: getDeviceId(), name: 'Emergency Bell' });
    } catch { /* noop */ }
    setRinging({ name: 'Emergency Bell' });
    await playBellSound({ bellType: 'EMERGENCY', durationSec: 10, volume: volumeRef.current });
    window.setTimeout(() => setRinging(null), 12000);
    void refreshToday();
  }, [refreshToday]);

  return {
    audioReady, engineOn, serverNow, offsetMs, today, next, countdownSec,
    ringing, lastRungAt, serverError, isLeader, isBellDevice,
    enableAudio, disableEngine, enableEngine, setBellDevice,
    ringManual, testBell, emergency, refresh,
  };
}
