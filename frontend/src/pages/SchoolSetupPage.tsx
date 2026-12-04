import { useEffect, useState, useRef, useCallback } from 'react';
import { schoolSetup } from '../api';
import type { SchoolProfile, Holiday, WorkingDay, Session } from '../types';
import toast from 'react-hot-toast';
import NepaliDateField from '../components/NepaliDateField';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { autoNepali, toNepali } from '../utils/nepaliTranslit';
import {
  THEMES, PageHeader, StatCard, TabCards, NoticeBar, Panel, SectionTitle,
  EmptyState, LoadingState, AddButton, RowActions, Field, ToggleRow, Modal,
  ModalFooter, StatusPill, Th, Tr, Badge, themeInputCls,
} from '../components/CuteUI';

type Tab = 'profile' | 'holidays' | 'working-days';

const TABS: { key: Tab; label: string; icon: string; desc: string }[] = [
  { key: 'profile', label: 'School Profile', icon: '🏫', desc: 'Manage school information & details' },
  { key: 'holidays', label: 'Holidays', icon: '🎉', desc: 'Manage school holidays & events' },
  { key: 'working-days', label: 'Schedule', icon: '⏰', desc: 'Working days & class sessions' },
];

interface ProfileField {
  label: string;
  key: string;
  type: string;
  col?: string;
  req?: boolean;
  placeholder?: string;
  help?: string;
  options?: { value: string; label: string }[];
}

const profileFieldGroups: { title: string; icon: string; fields: ProfileField[] }[] = [
  {
    title: 'Basic Information',
    icon: '📋',
    fields: [
      { label: 'School Name', key: 'name', type: 'text', col: 'sm:col-span-2', req: true, placeholder: 'e.g. Sunshine Secondary School', help: 'English मा लेख्दा तलको Nepali Name स्वतः भरिन्छ ✨' },
      { label: 'Nepali Name', key: 'nepali_name', type: 'text', col: 'sm:col-span-2', placeholder: 'स्कूलको नेपाली नाम', help: 'School Name बाट स्वतः भरिन्छ ✨ यसैमा English लेख्दा पनि Nepali हुन्छ' },
    ],
  },
  {
    title: 'Contact Details',
    icon: '📞',
    fields: [
      { label: 'Address', key: 'address', type: 'text', placeholder: 'e.g. Kathmandu, Nepal' },
      { label: 'Nepali Address', key: 'nepali_address', type: 'text', placeholder: 'ठेगाना', help: 'Address बाट स्वतः भरिन्छ ✨' },
      { label: 'Phone', key: 'phone', type: 'text', placeholder: 'e.g. 01-4xxxxxx' },
      { label: 'Email', key: 'email', type: 'email', placeholder: 'school@example.com' },
      { label: 'Website', key: 'website', type: 'text', placeholder: 'https://...' },
    ],
  },
  {
    title: 'Legal & Registration',
    icon: '📜',
    fields: [
      { label: 'PAN No', key: 'pan_no', type: 'text', placeholder: 'e.g. 123456789' },
      { label: 'Registration No', key: 'registration_no', type: 'text', placeholder: 'e.g. 123/2024' },
    ],
  },
  {
    title: 'Location',
    icon: '📍',
    fields: [
      { label: 'Province', key: 'province', type: 'text', placeholder: 'e.g. Bagmati' },
      { label: 'District', key: 'district', type: 'text', placeholder: 'e.g. Kathmandu' },
      { label: 'Municipality', key: 'municipality', type: 'text', placeholder: 'e.g. Kathmandu Metropolitan' },
      { label: 'Ward No', key: 'ward_no', type: 'text', placeholder: 'e.g. 1' },
    ],
  },
  {
    title: 'Academic Details',
    icon: '🎓',
    fields: [
      { label: 'School Type', key: 'school_type', type: 'select', placeholder: 'Select type', options: [{ value: '', label: '-- Select --' }, { value: 'Private', label: 'Private' }, { value: 'Public', label: 'Public' }, { value: 'Trust', label: 'Trust' }] },
      { label: 'Medium', key: 'medium', type: 'select', placeholder: 'Select medium', options: [{ value: '', label: '-- Select --' }, { value: 'Nepali', label: 'Nepali' }, { value: 'English', label: 'English' }, { value: 'Both', label: 'Both' }] },
      { label: 'Shift', key: 'shift', type: 'select', placeholder: 'Select shift', options: [{ value: '', label: '-- Select --' }, { value: 'Morning', label: 'Morning' }, { value: 'Day', label: 'Day' }, { value: 'Both', label: 'Both' }] },
      { label: 'Established Year', key: 'established_year', type: 'text', placeholder: 'e.g. 2056' },
    ],
  },
  {
    title: 'Fee Settings',
    icon: '💰',
    fields: [
      { label: 'Carry Forward Previous Session Dues', key: 'carry_forward_dues', type: 'toggle', placeholder: 'When enabled, unpaid dues from previous academic session are carried forward to the new session' },
      { label: 'Receipt Numbering Strategy', key: 'receipt_numbering', type: 'select', placeholder: 'Session-wise resets each year, global is continuous', options: [{ value: 'session', label: 'Session-wise (2083-000001)' }, { value: 'global', label: 'Global (receipt-pay-000001)' }] },
    ],
  },
];

const DAY_ICONS: Record<string, string> = {
  Sunday: '🙏',
  Monday: '📚',
  Tuesday: '🔬',
  Wednesday: '📝',
  Thursday: '📖',
  Friday: '⛅',
  Saturday: '🎮',
};

export default function SchoolSetupPage() {
  const [tab, setTab] = useState<Tab>('profile');

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleteType, setDeleteType] = useState<string>('');

  const confirmDelete = (id: number, name: string, type: string) => {
    setDeleteTarget({ id, name });
    setDeleteType(type);
    setShowDeleteConfirm(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    if (deleteType === 'holiday') await handleHolDelete(deleteTarget.id);
    else if (deleteType === 'session') await handleSessionDelete(deleteTarget.id);
  };

  const [profile, setProfile] = useState<Partial<SchoolProfile>>({});
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const profileFormRef = useRef<HTMLDivElement>(null);
  // Keeps the Roman text typed into a Nepali field so the whole word can be
  // transliterated (with the word dictionary) on every keystroke.
  const nepaliSourceRef = useRef<Record<string, string>>({});
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [holModal, setHolModal] = useState(false);
  const [holForm, setHolForm] = useState<Partial<Holiday>>({});
  const [holEditing, setHolEditing] = useState<number | null>(null);

  const [workingDays, setWorkingDays] = useState<WorkingDay[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);

  useEffect(() => {
    schoolSetup.getProfile().then(r => {
      const data: Partial<SchoolProfile> = r.data || {};
      // Existing profiles may have an English name but no Nepali name yet —
      // generate it from the name so the field is never left blank, and
      // persist it once so other pages (receipts, reports) can use it too.
      const autoFields: Record<string, string> = {};
      if (data.name && !data.nepali_name) {
        autoFields.nepali_name = toNepali(data.name);
        data.nepali_name = autoFields.nepali_name;
      }
      if (data.address && !data.nepali_address) {
        autoFields.nepali_address = toNepali(data.address);
        data.nepali_address = autoFields.nepali_address;
      }
      setProfile(data);
      nepaliSourceRef.current = {
        nepali_name: data.nepali_name || '',
        nepali_address: data.nepali_address || '',
      };
      if (data.name) setProfileSaved(true);
      if (Object.keys(autoFields).length) {
        schoolSetup.updateProfile(autoFields).catch((err) => {
          console.error('Failed to save auto-generated Nepali fields:', err);
        });
      }
    }).catch((err) => {
      console.error('Failed to load profile:', err);
    }).finally(() => setProfileLoading(false));
    loadHolidays();
    loadWorkingDays();
    loadSessions();
  }, []);

  const handleProfileSave = async () => {
    if (!profile.name?.trim()) {
      toast.error('School name is required');
      return;
    }
    if (profileSaving) return;
    setProfileSaving(true);
    try {
      // Make sure the persisted profile also has the auto-generated Nepali
      // values, even if the form was never edited by hand.
      const ready: Partial<SchoolProfile> = { ...profile };
      if (ready.name && !ready.nepali_name) ready.nepali_name = toNepali(ready.name);
      if (ready.address && !ready.nepali_address) ready.nepali_address = toNepali(ready.address);
      setProfile(ready);
      if (logoFile) {
        const formData = new FormData();
        Object.entries(ready).forEach(([key, val]) => {
          if (val !== null && val !== undefined && key !== 'logo' && key !== 'water_mark' && key !== 'created_at' && key !== 'updated_at') {
            formData.append(key, String(val));
          }
        });
        formData.append('logo', logoFile);
        await schoolSetup.updateProfile(formData);
      } else {
        const { logo, water_mark, created_at, updated_at, ...profileData } = ready as any;
        await schoolSetup.updateProfile(profileData);
      }
      setProfileSaved(true);
      setLogoFile(null);
      toast.success('School profile updated successfully!');
    } catch (err: any) {
      const msg = err?.response?.data
        ? Object.entries(err.response.data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ')
        : err?.message || 'Failed to update profile';
      toast.error(msg);
      console.error('Profile save error:', err);
    } finally {
      setProfileSaving(false);
    }
  };

  const setProfileField = (key: string, value: any) => setProfile(p => {
    const updated = { ...p, [key]: value };
    // Typing the English name/address auto-fills the Nepali (Devanagari)
    // version, unless the Nepali field was edited by hand.
    if (key === 'name') {
      updated.nepali_name = autoNepali(String(p.name ?? ''), String(value ?? ''), String(p.nepali_name ?? ''));
    } else if (key === 'address') {
      updated.nepali_address = autoNepali(String(p.address ?? ''), String(value ?? ''), String(p.nepali_address ?? ''));
    }
    if (key === 'name') nepaliSourceRef.current.nepali_name = String(updated.nepali_name ?? '');
    if (key === 'address') nepaliSourceRef.current.nepali_address = String(updated.nepali_address ?? '');
    return updated;
  });

  // Nepali fields also accept Roman typing: "kathmandu nepal" typed into the
  // Nepali Name box becomes "काठमाडौं नेपाल" as it is typed. We keep the raw
  // Roman source so each whole word is converted, never just its last letter.
  const setNepaliField = (key: string, raw: string) => {
    const prev = String((profile as any)[key] || '');
    let source = nepaliSourceRef.current[key] || '';
    if (!raw) {
      source = ''; // field was cleared
    } else if (raw.startsWith(prev)) {
      source += raw.slice(prev.length);
    } else if (raw.length < prev.length) {
      source = source.slice(0, -1); // backspace
    } else if (prev && raw.includes(prev)) {
      source = source + raw.replace(prev, '');
    } else {
      source = raw; // select-all / paste replacement
    }
    nepaliSourceRef.current[key] = source;
    setProfileField(key, source ? toNepali(source) : '');
  };

  const handleLogoChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error('Logo must be under 5MB'); return; }
    if (!file.type.startsWith('image/')) { toast.error('Only image files allowed'); return; }
    setLogoFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setLogoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  }, []);

  const handleLogoRemove = useCallback(() => {
    setLogoFile(null);
    setLogoPreview(null);
    setProfile(p => ({ ...p, logo: null }));
    if (logoInputRef.current) logoInputRef.current.value = '';
  }, []);

  const handleProfileEdit = () => {
    profileFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleProfileDelete = async () => {
    const emptyProfile: Partial<SchoolProfile> = {
      name: '', nepali_name: '', address: '', nepali_address: '',
      phone: '', email: '', website: '', pan_no: '', registration_no: '',
      school_type: '', medium: '', shift: '', established_year: '',
      province: '', district: '', municipality: '', ward_no: '',
      header_text: '', footer_text: '', receipt_footer: '',
      carry_forward_dues: false,
      receipt_numbering: 'session' as const,
    };
    try {
      await schoolSetup.updateProfile(emptyProfile);
      setProfile(emptyProfile);
      setProfileSaved(false);
      toast.success('School profile has been reset');
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to reset profile');
    }
  };

  const loadHolidays = () => schoolSetup.holidays.list().then(r => setHolidays(r.data.results || []));

  const openHolModal = (h?: Holiday) => {
    setHolEditing(h?.id ?? null);
    setHolForm(h ? { name: h.name, date: h.date, date_bs: h.date_bs || '', is_optional: h.is_optional, description: h.description } : { name: '', date: '', date_bs: '', is_optional: false, description: '' });
    setHolModal(true);
  };

  const handleHolSubmit = async () => {
    if (!holForm.name?.trim()) {
      toast.error('Holiday name is required');
      return;
    }
    if (!holForm.date && !holForm.date_bs) {
      toast.error('Holiday date is required');
      return;
    }
    try {
      const payload: any = { ...holForm };
      if (!payload.date) delete payload.date;
      if (holEditing) await schoolSetup.holidays.update(holEditing, payload);
      else await schoolSetup.holidays.create(payload);
      toast.success(holEditing ? 'Holiday updated' : 'Holiday created');
      setHolModal(false);
      loadHolidays();
    } catch (err: any) {
      const msg = err?.response?.data ? Object.entries(err.response.data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ') : 'Failed to save holiday';
      toast.error(msg);
    }
  };

  const handleHolDelete = async (id: number) => {
    try { await schoolSetup.holidays.delete(id); toast.success('Deleted'); loadHolidays(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const loadWorkingDays = () => schoolSetup.workingDays.list().then(r => setWorkingDays(r.data.results || []));
  const loadSessions = () => schoolSetup.sessions.list().then(r => setSessions(r.data.results || []));

  const toggleWorkingDay = async (wd: WorkingDay) => {
    try {
      await schoolSetup.workingDays.update(wd.id, { is_working: !wd.is_working });
      toast.success(`${wd.day_name} updated`);
      loadWorkingDays();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to update'); }
  };

  const [sessionModal, setSessionModal] = useState(false);
  const [sessionForm, setSessionForm] = useState<Partial<Session>>({});
  const [sessionEditing, setSessionEditing] = useState<number | null>(null);

  const openSessionModal = (s?: Session) => {
    setSessionEditing(s?.id ?? null);
    setSessionForm(s ? { name: s.name, start_time: s.start_time, end_time: s.end_time, is_active: s.is_active } : { name: '', start_time: '', end_time: '', is_active: true });
    setSessionModal(true);
  };

  const handleSessionSubmit = async () => {
    if (!sessionForm.name?.trim()) {
      toast.error('Session name is required');
      return;
    }
    if (!sessionForm.start_time) {
      toast.error('Start time is required');
      return;
    }
    if (!sessionForm.end_time) {
      toast.error('End time is required');
      return;
    }
    try {
      if (sessionEditing) await schoolSetup.sessions.update(sessionEditing, sessionForm);
      else await schoolSetup.sessions.create(sessionForm);
      toast.success(sessionEditing ? 'Session updated' : 'Session created');
      setSessionModal(false);
      loadSessions();
    } catch (err: any) {
      const msg = err?.response?.data ? Object.entries(err.response.data).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ') : 'Failed to save session';
      toast.error(msg);
    }
  };

  const handleSessionDelete = async (id: number) => {
    try { await schoolSetup.sessions.delete(id); toast.success('Deleted'); loadSessions(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const getCounts = () => ({
    holidays: holidays.length,
    workingDays: workingDays.filter(w => w.is_working).length,
    sessions: sessions.length,
    activeSessions: sessions.filter(s => s.is_active).length,
  });
  const counts = getCounts();

  return (
    <div className="animate-fadeIn space-y-3.5 setup-cute-page">
      <PageHeader dense theme={THEMES.sky} emoji="🏫" title="School Setup"
        subtitle="Profile, academic calendar & schedule — all in one happy place 💙"
        badge={{ emoji: '✅', value: profileLoading ? '—' : (profileSaved ? 'Ready' : 'Draft'), label: profileSaved ? 'Configured' : 'Status' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🏫" label="Profile"
          value={profileLoading ? '—' : (profile.name ? 'Saved' : 'Draft')} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🎉" label="Holidays" value={counts.holidays} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="⏰" label="Working Days" value={`${counts.workingDays}/7`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🕐" label="Sessions" value={counts.sessions} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="💚" label="Active Sessions" value={counts.activeSessions} tint="bg-amber-400" />
      </div>

      <TabCards dense theme={THEMES.sky} cols="grid-cols-1 sm:grid-cols-3"
        tabs={TABS.map(t => ({
          key: t.key, label: t.label, desc: t.desc, emoji: t.icon,
          count: t.key === 'holidays' ? counts.holidays : t.key === 'working-days' ? counts.sessions : undefined,
        }))}
        active={tab} onChange={k => setTab(k as Tab)} />

      {/* ===== TAB: PROFILE ===== */}
      {tab === 'profile' && (
        <div className="animate-fadeIn space-y-3.5" ref={profileFormRef}>
          {profileLoading ? (
            <Panel><LoadingState theme={THEMES.sky} label="Loading school profile…" /></Panel>
          ) : (
            <>
              {/* Logo Upload Section */}
              <Panel>
                <div className="p-4">
                  <SectionTitle emoji="🖼️" title="School Logo"
                    sub="Appears on marksheets, report cards and documents" />
                  <div className="mt-3 flex flex-wrap items-start gap-5">
                    {/* Logo Preview */}
                    <div className="w-28 h-28 shrink-0 rounded-2xl border-2 border-dashed border-sky-200 bg-gradient-to-br from-sky-50 to-indigo-50 flex items-center justify-center overflow-hidden">
                      {logoPreview ? (
                        <img src={logoPreview} alt="Logo preview" className="w-full h-full object-contain" />
                      ) : profile.logo ? (
                        <img src={profile.logo} alt="School logo" className="w-full h-full object-contain" />
                      ) : (
                        <div className="text-center">
                          <div className="text-3xl mb-1">🏫</div>
                          <span className="text-[10px] text-sky-400 font-semibold">No logo</span>
                        </div>
                      )}
                    </div>
                    {/* Upload Controls */}
                    <div className="flex-1 min-w-[220px] space-y-2.5">
                      <p className="text-sm text-slate-600">Upload your school logo. This will appear on marksheet, report card, and other documents.</p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoChange} className="hidden" id="logo-upload" />
                        <label htmlFor="logo-upload"
                          className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer">
                          <span className="text-base leading-none">📤</span> Choose Logo
                        </label>
                        {(logoPreview || profile.logo) && (
                          <button onClick={handleLogoRemove}
                            className="px-3 py-2.5 bg-rose-50 text-rose-600 text-sm font-bold rounded-2xl hover:bg-rose-100 transition-colors">✕ Remove</button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">Recommended: Square image, max 5MB. PNG or JPG.</p>
                      {logoFile && (
                        <NoticeBar tone="emerald" emoji="✅">
                          {logoFile.name} ({(logoFile.size / 1024).toFixed(0)} KB) — click Save to upload
                        </NoticeBar>
                      )}
                    </div>
                  </div>
                </div>
              </Panel>
            </>
          )}

          {!profileLoading && (
            profileFieldGroups.map((group, gi) => (
              <Panel key={gi}>
                <div className="p-4">
                  <SectionTitle emoji={group.icon} title={group.title} />
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {group.fields.map(f => (
                      <div key={f.key} className={f.col || ''}>
                        {f.type === 'toggle' ? (
                          <ToggleRow checked={!!(profile as any)[f.key]}
                            onChange={v => setProfileField(f.key, v)}
                            title={f.label} sub={f.placeholder} />
                        ) : (
                          <Field label={f.label} required={f.req} hint={f.help || (f.type === 'select' ? f.placeholder : undefined)}>
                            {f.type === 'select' ? (
                              <select value={(profile as any)[f.key] || ''}
                                onChange={e => setProfileField(f.key, e.target.value)}
                                className={themeInputCls(THEMES.sky)}>
                                {f.options?.map(o => (
                                  <option key={o.value} value={o.value}>{o.label}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={f.type}
                                value={(profile as any)[f.key] || ''}
                                onChange={e => (f.key === 'nepali_name' || f.key === 'nepali_address')
                                  ? setNepaliField(f.key, e.target.value)
                                  : setProfileField(f.key, e.target.value)}
                                placeholder={f.placeholder}
                                className={themeInputCls(THEMES.sky)}
                              />
                            )}
                          </Field>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>
            ))
          )}

          {!profileLoading && (
            <div className="flex justify-end">
              <button onClick={handleProfileSave} disabled={profileSaving}
                className="px-6 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                {profileSaving ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Saving...
                  </>
                ) : (
                  <><span>💾</span> Save Profile</>
                )}
              </button>
            </div>
          )}

          {/* Saved School Profile Data Table */}
          {!profileLoading && profileSaved && profile.name && (
            <Panel>
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm">🏫</span>
                  <div>
                    <h3 className="font-heading font-bold text-slate-800 text-sm">Saved School Information</h3>
                    <p className="text-slate-400 text-[11px]">Current school profile stored in database</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handleProfileEdit}
                    className="h-[30px] px-3 bg-white border border-sky-200 text-sky-600 text-[11px] font-bold rounded-xl hover:bg-sky-50 transition-all flex items-center gap-1.5 shadow-sm">
                    <span>✏️</span> Edit
                  </button>
                  <button onClick={() => { if (confirm('Are you sure you want to reset all school profile data?')) handleProfileDelete(); }}
                    className="h-[30px] px-3 bg-white border border-rose-200 text-rose-600 text-[11px] font-bold rounded-xl hover:bg-rose-50 transition-all flex items-center gap-1.5 shadow-sm">
                    <span>🗑️</span> Delete
                  </button>
                </div>
              </div>
              <div className="p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {/* Logo Display */}
                  {(profile.logo || logoPreview) && (
                    <div className="flex items-start gap-3 p-3 rounded-2xl bg-sky-50/80 border border-sky-100 col-span-full sm:col-span-1">
                      <span className="text-sm mt-0.5 shrink-0">🖼️</span>
                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">School Logo</p>
                        <img src={logoPreview || profile.logo || ''} alt="School Logo" className="mt-1 w-16 h-16 object-contain rounded-xl border border-slate-200 bg-white" />
                      </div>
                    </div>
                  )}
                  {[
                    { label: 'School Name', value: profile.name, icon: '🏫', highlight: true },
                    { label: 'Nepali Name', value: profile.nepali_name, icon: '🇳🇵' },
                    { label: 'Address', value: profile.address, icon: '📍' },
                    { label: 'Nepali Address', value: profile.nepali_address, icon: '📍' },
                    { label: 'Phone', value: profile.phone, icon: '📞' },
                    { label: 'Email', value: profile.email, icon: '✉️' },
                    { label: 'Website', value: profile.website, icon: '🌐' },
                    { label: 'PAN No', value: profile.pan_no, icon: '📋' },
                    { label: 'Registration No', value: profile.registration_no, icon: '📜' },
                    { label: 'Province', value: profile.province, icon: '🗺️' },
                    { label: 'District', value: profile.district, icon: '🏘️' },
                    { label: 'Municipality', value: profile.municipality, icon: '🏛️' },
                    { label: 'Ward No', value: profile.ward_no, icon: '#' },
                    { label: 'School Type', value: profile.school_type, icon: '🏷️' },
                    { label: 'Medium', value: profile.medium, icon: '📚' },
                    { label: 'Shift', value: profile.shift, icon: '⏰' },
                    { label: 'Established Year', value: profile.established_year, icon: '📅' },
                    { label: 'Carry Forward Dues', value: profile.carry_forward_dues ? 'Enabled' : 'Disabled', icon: '💰' },
                    { label: 'Receipt Numbering', value: profile.receipt_numbering === 'session' ? 'Session-wise (2083-000001)' : 'Global (PAY-000001)', icon: '🧾' },
                  ].filter(item => item.value).map((item, idx) => (
                    <div key={idx}
                      className={`flex items-start gap-2.5 p-2.5 rounded-2xl transition-all hover:shadow-md ${item.highlight ? 'bg-sky-50/80 border border-sky-100' : 'bg-white border border-slate-100 hover:border-sky-200' }`}>
                      <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">{item.label}</p>
                        <p className={`text-sm font-bold truncate ${item.highlight ? 'text-sky-700' : 'text-slate-700' }`}>{item.value}</p>
                      </div>
                    </div>
                  ))}
                  {Object.values(profile).every(v => !v) && (
                    <div className="col-span-full">
                      <EmptyState theme={THEMES.sky} emoji="📋" title="No school profile data yet"
                        hint="Fill in the form above and click Save Profile." />
                    </div>
                  )}
                </div>
              </div>
            </Panel>
          )}
        </div>
      )}

      {/* ===== TAB: HOLIDAYS ===== */}
      {tab === 'holidays' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🎉" title="Holidays"
            sub={`${counts.holidays} closure${counts.holidays === 1 ? '' : 's'} & celebration day${counts.holidays === 1 ? '' : 's'}`}
            right={<AddButton theme={THEMES.sky} onClick={() => openHolModal()} label="Add Holiday" />} />

          <Panel>
            {holidays.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="🎉" title="No holidays configured yet"
                hint="Add holidays to manage school closures and festival days."
                actionLabel="Add Holiday" onAction={() => openHolModal()} />
            ) : (
              <div className="p-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {holidays.map(h => (
                  <div key={h.id}
                    className="group relative bg-white/80 rounded-2xl border border-slate-100 p-3 hover:shadow-md hover:border-sky-200 transition-all duration-200">
                    <div className="flex items-start justify-between gap-2">
                      <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-lg ${
                        h.is_optional ? 'bg-gradient-to-br from-amber-100 to-orange-100' : 'bg-gradient-to-br from-rose-100 to-sky-100'
                      }`}>
                        {h.is_optional ? '🎊' : '📅'}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={h.is_optional ? 'amber' : 'rose'}>{h.is_optional ? 'Optional' : 'Mandatory'}</Badge>
                        <button onClick={() => openHolModal(h)} title="Edit"
                          className="p-1.5 rounded-xl text-sky-600 hover:bg-sky-50 transition-colors">✏️</button>
                        <button onClick={() => confirmDelete(h.id, h.name, 'holiday')} title="Delete"
                          className="p-1.5 rounded-xl bg-rose-50 text-rose-500 hover:bg-rose-100 transition-colors">🗑️</button>
                      </div>
                    </div>
                    <p className="font-bold text-slate-800 text-sm mt-2 truncate">{h.name}</p>
                    <p className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500 font-medium">
                      <span>📅</span>{h.date || h.date_bs || '—'}
                    </p>
                    {h.description && (
                      <p className="text-[11px] text-slate-400 mt-1.5 line-clamp-2">{h.description}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ===== TAB: WORKING DAYS ===== */}
      {tab === 'working-days' && (
        <div className="animate-fadeIn space-y-3.5">
          {/* Working Days */}
          <Panel>
            <div className="p-4">
              <SectionTitle emoji="📅" title="Working Days"
                sub="Which days of the week the school is open"
                right={
                  <div className="flex items-center gap-2">
                    <Badge tone="emerald">💚 {counts.workingDays} working</Badge>
                    <Badge tone="rose">😴 {7 - counts.workingDays} off</Badge>
                  </div>
                } />

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {workingDays.length === 0 ? (
                  <div className="col-span-full">
                    <EmptyState theme={THEMES.sky} emoji="📅" title="No working days configured"
                      hint="Working days will be auto-configured by the system." />
                  </div>
                ) : (
                  workingDays.map(wd => (
                    <div key={wd.id}
                      className={`rounded-2xl border p-3 transition-all duration-200 ${
                        wd.is_working
                          ? 'bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-200 shadow-sm'
                          : 'bg-white/70 border-slate-200'
                      }`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-9 h-9 rounded-2xl flex items-center justify-center text-base shrink-0 ${wd.is_working ? 'bg-white shadow-sm' : 'bg-slate-100'}`}>
                            {DAY_ICONS[wd.day_name] || '📅'}
                          </span>
                          <div className="min-w-0">
                            <p className={`font-bold text-sm truncate ${wd.is_working ? 'text-slate-800' : 'text-slate-500' }`}>{wd.day_name}</p>
                            {wd.is_working && wd.start_time && (
                              <p className="text-[11px] text-emerald-700 mt-0.5 font-medium truncate">
                                {wd.start_time} - {wd.end_time || '...'}
                              </p>
                            )}
                          </div>
                        </div>
                        <button onClick={() => toggleWorkingDay(wd)} title={`Toggle ${wd.day_name}`}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-all duration-300 shrink-0 ${
                            wd.is_working ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-sm shadow-emerald-200' : 'bg-slate-300'
                          }`}>
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-300 ${
                            wd.is_working ? 'translate-x-6' : 'translate-x-1'
                          }`} />
                        </button>
                      </div>
                      <p className={`mt-2 text-[10px] font-bold ${wd.is_working ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {wd.is_working ? '✅ Working Day' : '😴 Day Off'}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </Panel>

          {/* Sessions */}
          <Panel>
            <div className="p-4">
              <SectionTitle emoji="⏰" title="Class Sessions"
                sub="Periods / sessions for the daily timetable"
                right={<AddButton theme={THEMES.sky} onClick={() => openSessionModal()} label="Add Session" />} />

              <div className="mt-3">
                {sessions.length === 0 ? (
                  <EmptyState theme={THEMES.sky} emoji="⏰" title="No sessions configured yet"
                    hint="Add class sessions to define school periods."
                    actionLabel="Add Session" onAction={() => openSessionModal()} />
                ) : (
                  <div className="overflow-x-auto -mx-4 -mb-4">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 School Setup</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th className="w-12">#</Th>
                          <Th>Session</Th>
                          <Th>Time</Th>
                          <Th className="hidden md:table-cell">Status</Th>
                          <Th align="right" />
                        </tr>
                      </thead>
                      <tbody>
                        {sessions.map((s, idx) => (
                          <Tr key={s.id} theme={THEMES.sky}>
                            <td className="px-3 py-2.5">
                              <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${s.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">⏰</span>
                                <span className="font-bold text-slate-700 truncate">{s.name}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              {s.start_time ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700">
                                  🕐 {s.start_time} <span className="text-slate-300">→</span> {s.end_time || '...'}
                                </span>
                              ) : <span className="text-xs text-slate-300">—</span>}
                            </td>
                            <td className="px-3 py-2.5 hidden md:table-cell"><StatusPill active={s.is_active} /></td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => openSessionModal(s)} onDelete={() => confirmDelete(s.id, s.name, 'session')} />
                            </td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* ===== MODAL: Holiday ===== */}
      {holModal && (
        <Modal theme={THEMES.sky} emoji="🎉" title={holEditing ? 'Edit Holiday' : 'Add Holiday'}
          subtitle="Manage school closures & celebration days"
          onClose={() => setHolModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setHolModal(false)} onSubmit={handleHolSubmit}
            submitLabel={`✅ ${holEditing ? 'Update Holiday' : 'Create Holiday'}`} />}>
          <div className="space-y-4">
            <Field label="Holiday Name" required>
              <input type="text" value={holForm.name || ''} onChange={e => setHolForm(p => ({ ...p, name: e.target.value }))}
                className={themeInputCls(THEMES.sky)} placeholder="e.g. Dashain Festival" />
            </Field>
            <NepaliDateField label="Date (BS)" value={holForm.date_bs || ''} onChange={v => setHolForm(p => ({ ...p, date_bs: v }))} onAdChange={v => setHolForm(p => ({ ...p, date: v }))} />
            <Field label="Description (optional)">
              <textarea value={holForm.description || ''} onChange={e => setHolForm(p => ({ ...p, description: e.target.value }))} rows={2}
                className={`${themeInputCls(THEMES.sky)} resize-none`} placeholder="Brief description..." />
            </Field>
            <ToggleRow checked={holForm.is_optional || false} onChange={v => setHolForm(p => ({ ...p, is_optional: v }))}
              title="Optional holiday" sub="Students may choose to attend on this day" />
          </div>
        </Modal>
      )}

      {/* ===== MODAL: Session ===== */}
      {sessionModal && (
        <Modal theme={THEMES.sky} emoji="⏰" title={sessionEditing ? 'Edit Session' : 'Add Session'}
          subtitle="Define class periods for the daily timetable"
          onClose={() => setSessionModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setSessionModal(false)} onSubmit={handleSessionSubmit}
            submitLabel={`✅ ${sessionEditing ? 'Update Session' : 'Create Session'}`} />}>
          <div className="space-y-4">
            <Field label="Session Name" required>
              <input type="text" value={sessionForm.name || ''} onChange={e => setSessionForm(p => ({ ...p, name: e.target.value }))}
                className={themeInputCls(THEMES.sky)} placeholder="e.g. Morning Session" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start Time" required>
                <input type="time" value={sessionForm.start_time || ''} onChange={e => setSessionForm(p => ({ ...p, start_time: e.target.value }))}
                  className={themeInputCls(THEMES.sky)} />
              </Field>
              <Field label="End Time" required>
                <input type="time" value={sessionForm.end_time || ''} onChange={e => setSessionForm(p => ({ ...p, end_time: e.target.value }))}
                  className={themeInputCls(THEMES.sky)} />
              </Field>
            </div>
            <ToggleRow checked={sessionForm.is_active ?? true} onChange={v => setSessionForm(p => ({ ...p, is_active: v }))}
              title="Active session" sub="This session will be available for scheduling" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal
        open={showDeleteConfirm}
        name={deleteTarget?.name || ''}
        label={deleteType === 'holiday' ? 'Holiday' : 'Session'}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
}
