import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { HRSetting } from '../../types';
import {
  THEMES, PageHeader, Panel, SectionTitle, Field, ToggleRow, NoticeBar, Badge,
  LoadingState, themeInputCls,
} from '../../components/CuteUI';

type Form = {
  staff_id_prefix: string;
  staff_id_padding: string;
  contract_expiry_alert_days: string;
  document_expiry_alert_days: string;
  license_expiry_alert_days: string;
  allow_code_reuse: boolean;
};

const str = (v: any, fallback: string) =>
  v === null || v === undefined || v === '' ? fallback : String(v);
const int = (v: any, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback;
};

const toForm = (s?: Partial<HRSetting> | null): Form => ({
  staff_id_prefix: str(s?.staff_id_prefix, 'LAS-STAFF'),
  staff_id_padding: str(s?.staff_id_padding, '4'),
  contract_expiry_alert_days: str(s?.contract_expiry_alert_days, '30'),
  document_expiry_alert_days: str(s?.document_expiry_alert_days, '30'),
  license_expiry_alert_days: str(s?.license_expiry_alert_days, '60'),
  allow_code_reuse: !!s?.allow_code_reuse,
});

export default function HRSettingsSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [form, setForm] = useState<Form>(toForm());
  const [initial, setInitial] = useState<Form>(toForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.settings.get()
      .then(res => {
        const next = toForm(res.data);
        setForm(next);
        setInitial(next);
      })
      .catch((err: any) => {
        toast.error(err?.response?.data?.detail || 'Failed to load HR settings');
        setInitial(toForm());
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const set = (key: keyof Form, value: string | boolean) =>
    setForm(f => ({ ...f, [key]: value } as Form));

  const padding = Math.max(1, Math.min(10, int(form.staff_id_padding, 4)));
  const prefix = form.staff_id_prefix.trim() || 'STAFF';
  const nextCode = `${prefix}-${String(1).padStart(padding, '0')}`;

  const dirty = (Object.keys(form) as (keyof Form)[])
    .some(k => String(form[k]) !== String(initial[k]));

  const save = async () => {
    if (saving) return;
    if (!form.staff_id_prefix.trim()) { toast.error('Staff ID prefix is required'); return; }
    if (padding < 1) { toast.error('Padding must be at least 1'); return; }
    setSaving(true);
    const payload: Partial<HRSetting> = {
      staff_id_prefix: prefix,
      staff_id_padding: padding,
      contract_expiry_alert_days: int(form.contract_expiry_alert_days, 30),
      document_expiry_alert_days: int(form.document_expiry_alert_days, 30),
      license_expiry_alert_days: int(form.license_expiry_alert_days, 60),
      allow_code_reuse: form.allow_code_reuse,
    };
    try {
      await hrApi.settings.update(payload);
      const next = toForm({ ...(payload as HRSetting) });
      setForm(next);
      setInitial(next);
      toast.success('HR settings saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save HR settings');
    } finally { setSaving(false); }
  };

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="⚙️" title="HR Settings"
        subtitle="Employee codes and expiry alert windows 🧑‍💼"
        badge={{ emoji: '⚙️', value: padding, label: 'ID Padding' }} />

      {loading ? (
        <Panel><LoadingState theme={THEMES.sky} label="Loading HR settings…" /></Panel>
      ) : (
        <>
          <Panel>
            <div className="p-4">
              <SectionTitle emoji="🆔" title="Employee Code"
                sub="How a new employee code is generated" />
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Staff ID prefix" required hint="Text placed before the number, e.g. LAS-STAFF">
                  <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.staff_id_prefix}
                    onChange={e => set('staff_id_prefix', e.target.value)}
                    placeholder="LAS-STAFF" />
                </Field>
                <Field label="Number padding" required hint="Digits in the number part (1–10)">
                  <input type="number" min={1} max={10} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.staff_id_padding}
                    onChange={e => set('staff_id_padding', e.target.value)} />
                </Field>
              </div>
              <div className="mt-3">
                <NoticeBar tone="sky" emoji="🔎">
                  Next ID will look like:{' '}
                  <span className="font-mono font-bold">{nextCode}</span>
                </NoticeBar>
              </div>
            </div>
          </Panel>

          <Panel>
            <div className="p-4">
              <SectionTitle emoji="⏳" title="Expiry Alerts"
                sub="How many days before expiry staff get flagged" />
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Contract expiry alert" hint="Days before a contract ends">
                  <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.contract_expiry_alert_days}
                    onChange={e => set('contract_expiry_alert_days', e.target.value)} />
                </Field>
                <Field label="Document expiry alert" hint="Days before a document expires">
                  <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.document_expiry_alert_days}
                    onChange={e => set('document_expiry_alert_days', e.target.value)} />
                </Field>
                <Field label="License expiry alert" hint="Days before a license expires">
                  <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.license_expiry_alert_days}
                    onChange={e => set('license_expiry_alert_days', e.target.value)} />
                </Field>
              </div>
            </div>
          </Panel>

          <Panel>
            <div className="p-4">
              <SectionTitle emoji="🔁" title="Code Behaviour" sub="Reuse rules for codes" />
              <div className="mt-3">
                <ToggleRow checked={form.allow_code_reuse}
                  onChange={v => set('allow_code_reuse', v)}
                  title="Allow code reuse"
                  sub="A code can be given to a new staff member after the previous one leaves" />
              </div>
            </div>
          </Panel>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="sky">🔢 {nextCode}</Badge>
              <Badge tone="amber">📄 {int(form.document_expiry_alert_days, 30)}d</Badge>
              <Badge tone="rose">📜 {int(form.license_expiry_alert_days, 60)}d</Badge>
              {dirty && <Badge tone="rose">● Unsaved changes</Badge>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setForm(initial)} disabled={!dirty || saving}
                className="px-3.5 py-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-2xl hover:bg-slate-100 transition-all disabled:opacity-40">
                Reset
              </button>
              <button onClick={save} disabled={saving || !dirty}
                className="px-6 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                {saving ? (
                  <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Saving…</>
                ) : (
                  <><span>💾</span> Save Settings</>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
