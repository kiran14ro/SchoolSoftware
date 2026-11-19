import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { signatureApi, type SignatureDesignation } from '../api';
import { useAuth } from '../context/AuthContext';
import type { SchoolProfile } from '../types';
import { resolveMediaUrl } from '../utils/signatures';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  NoticeBar, Field, LoadingState, Badge,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

interface DesignationConfig {
  key: SignatureDesignation;
  title: string;
  icon: string;
  desc: string;
  hint: string;
}

const DESIGNATIONS: DesignationConfig[] = [
  {
    key: 'principal',
    title: 'Principal',
    icon: '👨‍🏫',
    desc: 'Signs certificates, admit cards, marksheets and invoices',
    hint: 'Appears on certificates, report cards, admit cards and invoices',
  },
  {
    key: 'vice_principal',
    title: 'Vice Principal',
    icon: '🧑‍🏫',
    desc: 'Signs marksheets and report cards as school supervisor',
    hint: 'Appears on report cards as School Supervisor',
  },
  {
    key: 'accountant',
    title: 'Accountant',
    icon: '🧾',
    desc: 'Signs fee receipts and collection bills',
    hint: 'Appears on fee receipts, collection bills and invoices',
  },
];

const MAX_SIZE = 2 * 1024 * 1024;

/** One visual language for all three designations — same sizes everywhere. */
const ACCENTS = [
  {
    grad: 'from-sky-400 to-blue-500',
    soft: 'from-sky-50 to-indigo-50',
    border: 'border-sky-200',
    text: 'text-sky-700',
    shadow: 'shadow-sky-200/50',
    glow: 'bg-sky-400',
  },
  {
    grad: 'from-violet-400 to-purple-500',
    soft: 'from-violet-50 to-fuchsia-50',
    border: 'border-violet-200',
    text: 'text-violet-700',
    shadow: 'shadow-violet-200/50',
    glow: 'bg-violet-400',
  },
  {
    grad: 'from-amber-400 to-orange-500',
    soft: 'from-amber-50 to-orange-50',
    border: 'border-amber-200',
    text: 'text-amber-700',
    shadow: 'shadow-amber-200/50',
    glow: 'bg-amber-400',
  },
];

export default function SignatureSetupPage() {
  const { user } = useAuth();
  const isAccountant = user?.role === 'ACCOUNTANT';
  const [profile, setProfile] = useState<Partial<SchoolProfile> | null>(null);
  const [loading, setLoading] = useState(true);

  const [names, setNames] = useState<Record<SignatureDesignation, string>>({
    principal: '',
    vice_principal: '',
    accountant: '',
  });
  const [files, setFiles] = useState<Record<SignatureDesignation, File | null>>({
    principal: null,
    vice_principal: null,
    accountant: null,
  });
  const [previews, setPreviews] = useState<Record<SignatureDesignation, string | null>>({
    principal: null,
    vice_principal: null,
    accountant: null,
  });
  const [saving, setSaving] = useState<Record<SignatureDesignation, boolean>>({
    principal: false,
    vice_principal: false,
    accountant: false,
  });
  const inputRefs = useRef<Record<SignatureDesignation, HTMLInputElement | null>>({
    principal: null,
    vice_principal: null,
    accountant: null,
  });

  const load = useCallback(() => {
    setLoading(true);
    signatureApi.get().then(r => {
      setProfile(r.data);
      setNames({
        principal: r.data.principal_name || '',
        vice_principal: r.data.vice_principal_name || '',
        accountant: r.data.accountant_name || '',
      });
    }).catch(() => toast.error('Failed to load school profile')).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const isLocked = (key: SignatureDesignation) => isAccountant && key !== 'accountant';

  const handleFileChange = useCallback((key: SignatureDesignation, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_SIZE) { toast.error('Signature image must be under 2MB'); return; }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { toast.error('Only PNG, JPG or WebP images allowed'); return; }
    setFiles(f => ({ ...f, [key]: file }));
    const reader = new FileReader();
    reader.onload = ev => setPreviews(p => ({ ...p, [key]: ev.target?.result as string }));
    reader.readAsDataURL(file);
  }, []);

  const handleRemove = useCallback((key: SignatureDesignation) => {
    setFiles(f => ({ ...f, [key]: null }));
    setPreviews(p => ({ ...p, [key]: null }));
    if (inputRefs.current[key]) inputRefs.current[key].value = '';
  }, []);

  const handleSave = useCallback(async (key: SignatureDesignation) => {
    if (isLocked(key)) return;
    if (saving[key]) return;
    if (!names[key].trim() && !files[key]) {
      toast.error('Enter a name and/or choose a signature image');
      return;
    }
    setSaving(s => ({ ...s, [key]: true }));
    try {
      await signatureApi.update(key, names[key].trim(), files[key]);
      toast.success(`${DESIGNATIONS.find(d => d.key === key)?.title} signature saved`);
      setFiles(f => ({ ...f, [key]: null }));
      setPreviews(p => ({ ...p, [key]: null }));
      if (inputRefs.current[key]) inputRefs.current[key].value = '';
      load();
    } catch (err: any) {
      const data = err?.response?.data;
      const msg = data?.detail
        ? (Array.isArray(data.detail) ? data.detail.map((d: any) => d.detail || String(d)).join('; ') : data.detail)
        : data
          ? Object.entries(data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ')
          : err?.message || 'Failed to save signature';
      toast.error(msg);
    } finally {
      setSaving(s => ({ ...s, [key]: false }));
    }
  }, [names, files, saving, isLocked, load]);

  if (loading && !profile) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="✍️" title="Signature Management"
          subtitle="Upload signature images once — they are automatically shown on printed documents 💙"
          badge={{ emoji: '⏳', value: '—', label: 'Loading' }} />
        <Panel><LoadingState theme={theme} label="Loading signature settings…" /></Panel>
      </div>
    );
  }

  const configuredCount = DESIGNATIONS.filter(d => names[d.key]?.trim() || profile?.[`${d.key}_signature` as keyof SchoolProfile]).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="✍️" title="Signature Management"
        subtitle="Upload signature images once — they are automatically shown on printed documents 💙"
        decor={['🖋️', '✨', '💫']}
        badge={{ emoji: '✅', value: `${configuredCount}/3`, label: 'Configured' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="✅" label="Configured" value={`${configuredCount}/3`} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="👨‍🏫" label="Principal" value={names.principal?.trim() ? 'Ready' : 'Pending'} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🧑‍🏫" label="Vice Principal" value={names.vice_principal?.trim() ? 'Ready' : 'Pending'} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🧾" label="Accountant" value={names.accountant?.trim() ? 'Ready' : 'Pending'} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🖼️" label="Formats" value="PNG·JPG·WebP" tint="bg-amber-400" hint="max 2 MB" />
      </div>

      {isAccountant && (
        <NoticeBar tone="amber" emoji="🔒">
          You are logged in as an Accountant — you can only manage the <b>Accountant</b> signature. Other signatures are managed by the admin.
        </NoticeBar>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {DESIGNATIONS.map((designation, index) => {
          const key = designation.key;
          const locked = isLocked(key);
          const accent = ACCENTS[index];
          const imageUrl = resolveMediaUrl(profile?.[`${key}_signature` as keyof SchoolProfile] as string | null);
          const preview = previews[key] || imageUrl;
          return (
            <Panel key={key} className={`relative overflow-hidden h-full flex flex-col p-0 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl ${locked ? 'opacity-90' : ''}`}>
              {/* same-size cute header for every designation */}
              <div className={`relative h-[92px] bg-gradient-to-r ${accent.grad} px-4 py-3 overflow-hidden`}>
                <div className="absolute -top-8 -right-4 w-28 h-28 rounded-full bg-white/15 blur-xl" />
                <div className="absolute -bottom-10 left-2 w-24 h-24 rounded-full bg-white/10 blur-lg" />
                <div className="relative z-10 flex items-center gap-3">
                  <span className="w-11 h-11 rounded-2xl bg-white/25 border border-white/40 backdrop-blur-sm grid place-items-center text-xl shrink-0 shadow-inner">
                    {designation.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-extrabold text-white leading-tight font-heading truncate">{designation.title}</h3>
                    <p className="text-[10px] text-white/85 leading-snug line-clamp-2">{designation.desc}</p>
                  </div>
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${accent.glow} ring-4 ring-white/25`} title={preview ? 'Ready' : 'Pending'} />
                </div>
              </div>

              <div className="p-4 flex flex-col flex-1">
                {/* identical preview frame on all three cards */}
                <div className={`w-full h-28 rounded-2xl border-2 border-dashed ${accent.border} bg-gradient-to-br ${accent.soft} grid place-items-center overflow-hidden relative`}>
                  {preview ? (
                    <img src={preview} alt={`${designation.title} preview`}
                      className="max-w-[92%] max-h-[86%] object-contain" />
                  ) : (
                    <div className="text-center">
                      <span className="text-3xl block opacity-40">✒️</span>
                      <span className={`text-[10px] font-bold ${accent.text}`}>No signature yet</span>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 text-[9px] font-extrabold text-slate-400 bg-white/70 px-1.5 py-0.5 rounded-md">
                    {preview ? '🖼️ Preview' : '⏳ Empty'}
                  </span>
                </div>

                <p className="mt-2 text-[11px] leading-snug text-slate-400 min-h-[32px]">{designation.hint}</p>

                <div className="mt-auto space-y-2.5 pt-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap min-h-[38px]">
                    {locked ? (
                      <Badge tone="amber">🔒 Admin only</Badge>
                    ) : (
                      <>
                        <input
                          ref={el => { inputRefs.current[key] = el; }}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={e => handleFileChange(key, e)}
                          className="hidden"
                          id={`sig-upload-${key}`}
                        />
                        <label htmlFor={`sig-upload-${key}`}
                          className={`inline-flex items-center gap-1.5 h-9 px-3.5 bg-gradient-to-r ${accent.grad} text-white rounded-xl text-[11px] font-extrabold shadow-md ${accent.shadow} cursor-pointer hover:shadow-lg hover:scale-[1.02] active:scale-95 transition-all`}>
                          <span>📤</span> {imageUrl ? 'Replace' : 'Upload'}
                        </label>
                        {(previews[key] || imageUrl) && (
                          <button onClick={() => handleRemove(key)}
                            className="inline-flex items-center gap-1 h-9 px-3 bg-rose-50 text-rose-600 text-[11px] font-bold rounded-xl hover:bg-rose-100 transition-colors">
                            ✕ Remove
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {files[key] && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-xl text-[10px] font-semibold truncate max-w-full">
                      ✅ <span className="truncate">{files[key].name}</span> ({(files[key].size / 1024).toFixed(0)} KB)
                    </div>
                  )}

                  <Field label="Name on document">
                    <input
                      type="text"
                      value={names[key]}
                      onChange={e => setNames(n => ({ ...n, [key]: e.target.value }))}
                      disabled={locked}
                      placeholder={`${designation.title} name`}
                      className={`${inp} disabled:bg-slate-50 disabled:text-slate-400`}
                    />
                  </Field>

                  {!locked && (
                    <button
                      onClick={() => handleSave(key)}
                      disabled={saving[key] || (!names[key].trim() && !files[key])}
                      className={`w-full h-10 bg-gradient-to-r ${accent.grad} text-white rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 shadow-lg ${accent.shadow} hover:shadow-xl hover:scale-[1.01] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100`}
                    >
                      {saving[key] ? (
                        <>
                          <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <><span>💾</span> Save {designation.title} Signature</>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      <NoticeBar tone="sky" emoji="💡">
        Tip: keep signature images transparent PNG, roughly the same width — they are scaled to a <b>uniform size</b> on certificates, report cards and receipts automatically.
      </NoticeBar>
    </div>
  );
}
