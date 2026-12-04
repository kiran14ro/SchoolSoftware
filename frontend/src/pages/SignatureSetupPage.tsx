import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import toast from 'react-hot-toast';
import { signatureApi, type SignatureDesignation } from '../api';
import { useAuth } from '../context/AuthContext';
import type { SchoolProfile } from '../types';
import { resolveMediaUrl } from '../utils/signatures';

const MAX_SIZE = 2 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

interface DesignationConfig {
  key: SignatureDesignation;
  title: string;
  short: string;
  tone: string;
  desc: string;
  hint: string;
}

const DESIGNATIONS: DesignationConfig[] = [
  {
    key: 'principal',
    title: 'Principal',
    short: 'P',
    tone: 'teal',
    desc: 'Signs certificates, admit cards, marksheets and invoices.',
    hint: 'Shown on certificates, report cards, admit cards and invoices.',
  },
  {
    key: 'vice_principal',
    title: 'Vice Principal',
    short: 'V',
    tone: 'indigo',
    desc: 'Signs marksheets and report cards as school supervisor.',
    hint: 'Shown on report cards as School Supervisor.',
  },
  {
    key: 'accountant',
    title: 'Accountant',
    short: 'A',
    tone: 'amber',
    desc: 'Signs fee receipts, collection bills and invoices.',
    hint: 'Shown on fee receipts, collection bills and invoices.',
  },
];

const ICONS = {
  upload: 'M12 16V4m0 0-5 5m5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
  pen: 'm14 5 5 5M4 20l1-4L16.5 4.5a2.12 2.12 0 0 1 3 3L8 19l-4 1Z',
  check: 'm5 13 4 4L19 7',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5Z',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
};

function Icon({ name, size = 17 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

function errorMessage(err: any): string {
  const data = err?.response?.data;
  if (!data) return err?.message || 'Could not save the signature.';
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail)) return data.detail.map((d: any) => d.detail || String(d)).join('; ');
  if (typeof data === 'object') {
    return Object.entries(data).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`).join('; ');
  }
  return 'Could not save the signature.';
}

type FlagRecord = Record<SignatureDesignation, boolean>;
type TextRecord = Record<SignatureDesignation, string>;
type FileRecord = Record<SignatureDesignation, File | null>;
type PreviewRecord = Record<SignatureDesignation, string | null>;
type InputRecord = Record<SignatureDesignation, HTMLInputElement | null>;

const emptyFlags = (): FlagRecord => ({ principal: false, vice_principal: false, accountant: false });
const emptyText = (): TextRecord => ({ principal: '', vice_principal: '', accountant: '' });
const emptyFiles = (): FileRecord => ({ principal: null, vice_principal: null, accountant: null });
const emptyPreviews = (): PreviewRecord => ({ principal: null, vice_principal: null, accountant: null });
const emptyInputs = (): InputRecord => ({ principal: null, vice_principal: null, accountant: null });

export default function SignatureSetupPage() {
  const { user } = useAuth();
  const isAccountant = user?.role === 'ACCOUNTANT';

  const [profile, setProfile] = useState<Partial<SchoolProfile> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [names, setNames] = useState<TextRecord>(emptyText);
  const [files, setFiles] = useState<FileRecord>(emptyFiles);
  const [previews, setPreviews] = useState<PreviewRecord>(emptyPreviews);
  const [saving, setSaving] = useState<FlagRecord>(emptyFlags);
  const [errors, setErrors] = useState<PreviewRecord>(emptyPreviews);
  const inputRefs = useRef<InputRecord>(emptyInputs());

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return signatureApi.get().then(response => {
      const data = response.data || {};
      setProfile(data);
      setNames({
        principal: data.principal_name || '',
        vice_principal: data.vice_principal_name || '',
        accountant: data.accountant_name || '',
      });
    }).catch(() => {
      setLoadError(true);
      toast.error('Could not load signature settings.');
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const isLocked = (key: SignatureDesignation) => isAccountant && key !== 'accountant';
  const savedImage = (key: SignatureDesignation) => resolveMediaUrl(profile?.[`${key}_signature` as keyof SchoolProfile] as string | null | undefined);
  const previewFor = (key: SignatureDesignation) => previews[key] || savedImage(key);
  const isReady = (key: SignatureDesignation) => Boolean(names[key]?.trim() || savedImage(key));
  const configuredCount = DESIGNATIONS.filter(designation => isReady(designation.key)).length;

  const clearFile = useCallback((key: SignatureDesignation) => {
    setFiles(current => ({ ...current, [key]: null }));
    setPreviews(current => ({ ...current, [key]: null }));
    setErrors(current => ({ ...current, [key]: null }));
    if (inputRefs.current[key]) inputRefs.current[key].value = '';
  }, []);

  const handleFileChange = useCallback((key: SignatureDesignation, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    let problem: string | null = null;
    if (!ACCEPTED_TYPES.includes(file.type)) problem = 'Use a PNG, JPG or WebP image.';
    else if (file.size > MAX_SIZE) problem = 'Image must be smaller than 2 MB.';

    if (problem) {
      setErrors(current => ({ ...current, [key]: problem }));
      toast.error(problem);
      event.target.value = '';
      return;
    }

    setErrors(current => ({ ...current, [key]: null }));
    setFiles(current => ({ ...current, [key]: file }));
    const reader = new FileReader();
    reader.onload = ev => setPreviews(current => ({ ...current, [key]: ev.target?.result as string }));
    reader.readAsDataURL(file);
  }, []);

  const handleSave = useCallback(async (key: SignatureDesignation) => {
    if (isLocked(key) || saving[key]) return;

    const name = (names[key] || '').trim();
    const file = files[key];
    let problem: string | null = null;
    if (!name && !file) problem = 'Add a name or choose an image before saving.';
    else if (file && !ACCEPTED_TYPES.includes(file.type)) problem = 'Use a PNG, JPG or WebP image.';
    else if (file && file.size > MAX_SIZE) problem = 'Image must be smaller than 2 MB.';

    if (problem) {
      setErrors(current => ({ ...current, [key]: problem }));
      toast.error(problem);
      return;
    }

    setSaving(current => ({ ...current, [key]: true }));
    setErrors(current => ({ ...current, [key]: null }));
    try {
      await signatureApi.update(key, name, file);
      toast.success(`${DESIGNATIONS.find(designation => designation.key === key)?.title} signature saved.`);
      clearFile(key);
      await load();
    } catch (err: any) {
      const message = errorMessage(err);
      setErrors(current => ({ ...current, [key]: message }));
      toast.error(message);
    } finally {
      setSaving(current => ({ ...current, [key]: false }));
    }
  }, [names, files, saving, isAccountant, load, clearFile]);

  if (loading && !profile) {
    return (
      <div className="sg-page animate-fadeIn setup-cute-page">
        <div className="sg-head">
          <div className="sg-head-copy">
            <div className="sg-eyebrow">School setup / Signatures</div>
            <h1 className="sg-title">Signature Management</h1>
            <p className="sg-subtitle">Loading signature settings…</p>
          </div>
        </div>
        <div className="sg-grid">
          {DESIGNATIONS.map(designation => (
            <div className="sg-card sg-loading" key={designation.key}>
              <div className="sg-skeleton sg-skeleton-title" />
              <div className="sg-skeleton sg-skeleton-box" />
              <div className="sg-skeleton sg-skeleton-line" />
              <div className="sg-skeleton sg-skeleton-btn" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="sg-page animate-fadeIn setup-cute-page">
      <div className="sg-head">
        <div className="sg-head-copy">
          <div className="sg-eyebrow">School setup / Signatures</div>
          <h1 className="sg-title">Signature Management</h1>
          <p className="sg-subtitle">
            Upload each signature once. Certificates, report cards and receipts pick the right one automatically.
          </p>
        </div>
        <div className="sg-head-status">
          <div className="sg-count">
            <strong>{configuredCount}</strong>
            <span>/ 3</span>
          </div>
          <span className="sg-count-label">signatures ready</span>
        </div>
      </div>

      <div className="sg-strip">
        <div className="sg-strip-item">
          <span className="sg-strip-dot" />
          <span><b>{configuredCount} of 3</b> configured</span>
        </div>
        <span className="sg-strip-divider" />
        <div className="sg-strip-item"><b>PNG · JPG · WebP</b> · max 2 MB</div>
        <span className="sg-strip-divider" />
        <div className="sg-strip-item">Transparent images work best</div>
      </div>

      {isAccountant && (
        <div className="sg-notice">
          <Icon name="lock" size={16} />
          <span>
            Signed in as Accountant — only the <b>Accountant</b> signature can be changed here. The other two are managed by an administrator.
          </span>
        </div>
      )}

      {loadError && (
        <div className="sg-notice sg-notice-error">
          <span>Profile details could not be loaded.</span>
          <button className="sg-inline-btn" onClick={() => load()}>
            <Icon name="refresh" size={14} /> Retry
          </button>
        </div>
      )}

      <div className="sg-grid">
        {DESIGNATIONS.map(designation => {
          const key = designation.key;
          const locked = isLocked(key);
          const preview = previewFor(key);
          const ready = isReady(key);
          const file = files[key];
          const busy = saving[key];
          const error = errors[key];

          return (
            <article className={`sg-card sg-${designation.tone}${locked ? ' is-locked' : ''}`} key={key}>
              <div className="sg-card-head">
                <div className="sg-avatar">{designation.short}</div>
                <div className="sg-card-title">
                  <h2>{designation.title}</h2>
                  <p>{designation.desc}</p>
                </div>
                <span className={`sg-status ${ready ? 'is-ready' : 'is-pending'}`}>
                  <Icon name={ready ? 'check' : 'pen'} size={13} />
                  {ready ? 'Ready' : 'Pending'}
                </span>
              </div>

              <div className={`sg-preview${preview ? ' has-image' : ''}`}>
                {preview ? (
                  <img src={preview} alt={`${designation.title} signature`} />
                ) : (
                  <div className="sg-preview-empty">
                    <Icon name="pen" size={24} />
                    <span>No signature uploaded</span>
                  </div>
                )}
                <span className="sg-preview-tag">{file ? 'New selection' : preview ? 'On file' : 'Awaiting upload'}</span>
              </div>

              <p className="sg-hint">{designation.hint}</p>

              <label className="sg-label" htmlFor={`sig-name-${key}`}>Name on document</label>
              <input
                id={`sig-name-${key}`}
                type="text"
                value={names[key]}
                disabled={locked}
                placeholder={`${designation.title} name`}
                className={`sg-input${locked ? ' is-disabled' : ''}`}
                onChange={event => {
                  const value = event.target.value;
                  setNames(current => ({ ...current, [key]: value }));
                  if (errors[key]) setErrors(current => ({ ...current, [key]: null }));
                }}
              />

              {error && <div className="sg-error">{error}</div>}

              {locked ? (
                <div className="sg-locked"><Icon name="lock" size={14} /> Managed by an administrator</div>
              ) : (
                <div className="sg-controls">
                  <label className="sg-upload" htmlFor={`sig-file-${key}`}>
                    <input
                      id={`sig-file-${key}`}
                      ref={element => { inputRefs.current[key] = element; }}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      style={{ display: 'none' }}
                      onChange={event => handleFileChange(key, event)}
                    />
                    <Icon name="upload" size={15} />
                    {preview ? 'Replace image' : 'Upload image'}
                  </label>
                  {file && (
                    <button type="button" className="sg-clear" onClick={() => clearFile(key)}>Clear</button>
                  )}
                  <button
                    type="button"
                    className="sg-save"
                    disabled={busy}
                    onClick={() => handleSave(key)}
                  >
                    {busy ? 'Saving…' : 'Save signature'}
                  </button>
                </div>
              )}

              {file && (
                <div className="sg-filechip">
                  <span className="sg-filechip-name">{file.name}</span>
                  <span>{(file.size / 1024).toFixed(0)} KB</span>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="sg-tip">
        <b>Tip&nbsp; </b>
        Keep signature images on a transparent background and roughly the same width — they are scaled to a uniform size on every printed document.
      </div>
    </div>
  );
}
