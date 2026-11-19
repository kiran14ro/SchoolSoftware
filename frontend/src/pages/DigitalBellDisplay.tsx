import { useEffect, useState } from 'react';
import { bellApi, schoolSetup } from '../api';
import { useDigitalBellEngine } from '../hooks/useDigitalBellEngine';
import { formatBsFull, formatNpTime, formatBellTimeNp, formatCountdownNp } from '../utils/nepaliDate';
import type { BellNotice } from '../types';

export default function DigitalBellDisplay() {
  const engine = useDigitalBellEngine({});
  const { serverNow, today, next, countdownSec } = engine;
  const [school, setSchool] = useState('');
  const [logo, setLogo] = useState('');
  const [notices, setNotices] = useState<BellNotice[]>([]);

  useEffect(() => {
    schoolSetup.getProfile().then((r: any) => {
      setSchool((r.data?.name || 'SCHOOL').toUpperCase());
      setLogo(r.data?.logo || '');
    }).catch(() => {});
    let stop = false;
    const load = () => {
      bellApi.notices.active(true).then((r: any) => {
        if (!stop) setNotices(r?.data?.results ?? r?.data ?? []);
      }).catch(() => {});
    };
    load();
    const iv = window.setInterval(load, 60000);
    return () => { stop = true; window.clearInterval(iv); };
  }, []);

  const ticker = notices.map((n) => `📢 ${n.title}${n.message ? ' — ' + n.message : ''}`).join('   •   ');

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-[#075985] text-white flex flex-col items-center justify-center p-6 text-center">
      {logo && <img src={logo} alt="logo" className="h-20 mb-3 bg-white rounded-full p-1" />}
      <h1 className="text-3xl md:text-5xl font-bold tracking-wide">{school || 'SCHOOL'}</h1>
      <div className="mt-1 text-sky-200 tracking-widest">🔔 DIGITAL SCHOOL BELL</div>
      <div className={`mt-3 px-4 py-1 rounded-full text-sm font-bold ${engine.audioReady && engine.engineOn ? 'bg-green-500' : 'bg-red-500'}`}>
        {engine.audioReady && engine.engineOn ? '🟢 DIGITAL BELL ACTIVE' : '🔴 DIGITAL BELL INACTIVE'}
      </div>
      {today?.special_schedule && (
        <div className="mt-2 px-4 py-1 rounded-full text-sm font-bold bg-amber-500">
          ⭐ {today.special_schedule.name} — SPECIAL SCHEDULE
        </div>
      )}
      {(!engine.audioReady || !engine.engineOn) && (
        <button className="mt-3 bg-white text-[#075985] font-bold px-6 py-2 rounded-full" onClick={engine.enableAudio}>
          🔊 Click once to Enable Bell
        </button>
      )}
      <div className="mt-4 text-xl font-semibold">{serverNow ? formatBsFull(serverNow) : ''}</div>
      <div className="text-6xl md:text-8xl font-bold tabular-nums mt-2">{serverNow ? formatNpTime(serverNow) : '—'}</div>
      {engine.ringing ? (
        <div className="mt-6 animate-pulse">
          <div className="text-5xl">🔔 🔔 🔔</div>
          <div className="text-3xl font-bold mt-2">{(engine.ringing as any).name || 'BELL'}</div>
          <div className="text-xl">BELL RINGING</div>
          <div className="text-5xl">🔔 🔔 🔔</div>
        </div>
      ) : (
        <div className="mt-6">
          <div className="text-sky-200 tracking-widest text-sm">NEXT BELL</div>
          <div className="text-4xl font-bold">{next ? next.name : '—'}</div>
          <div className="text-xl">{next ? formatBellTimeNp(next.start_time) : today?.suppressed ? today.suppress_reason : 'No more bells today'}</div>
          <div className="text-5xl font-bold tabular-nums mt-2">{next ? formatCountdownNp(countdownSec) : ''}</div>
        </div>
      )}
      {ticker && (
        <div className="mt-6 max-w-4xl bg-white/15 rounded-lg px-4 py-2 font-semibold overflow-hidden whitespace-nowrap text-ellipsis">
          {ticker}
        </div>
      )}
      {engine.serverError && <div className="mt-4 text-red-300 text-sm">🔴 {engine.serverError}</div>}
      <div className="flex gap-4 mt-8">
        <a href="/digital-bell" className="text-sky-300 underline text-sm">← Manage bells</a>
        <a href="#" onClick={(e) => { e.preventDefault(); try { document.documentElement.requestFullscreen?.(); } catch { /* noop */ } }} className="text-sky-300 underline text-sm">⛶ Fullscreen</a>
      </div>
    </div>
  );
}
