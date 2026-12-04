import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { certificateApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import SearchableSelect from '../components/SearchableSelect';
import NepaliDateField from '../components/NepaliDateField';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import CuteDataTable, { type CuteColumn } from '../components/CuteDataTable';
import {
  THEMES, PageHeader, StatCard, TabCards, Field, ToggleRow,
  Modal, ModalFooter, themeInputCls,
} from '../components/CuteUI';

type Tab = 'templates' | 'certificates';

interface TemplateForm {
  name: string; certificate_type: string; content: string; is_active: boolean;
}

interface CertForm {
  student: number; certificate_type: string; template: number | null;
  issue_date: string; issue_date_bs: string; academic_year: number | null; remarks: string;
}

const emptyTemplate: TemplateForm = { name: '', certificate_type: 'TC', content: '', is_active: true };
const emptyCert: CertForm = { student: 0, certificate_type: 'TC', template: null, issue_date: '', issue_date_bs: '', academic_year: null, remarks: '' };

export default function CertificatesPage() {
  const { currentYear } = useActiveAcademicYear();
  const newCert = (): CertForm => ({ ...emptyCert, academic_year: currentYear?.id ?? null });
  const [tab, setTab] = useState<Tab>('certificates');
  const [templates, setTemplates] = useState<any[]>([]);
  const [certs, setCerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [tForm, setTForm] = useState<TemplateForm>(emptyTemplate);
  const [cForm, setCForm] = useState<CertForm>(emptyCert);
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      if (tab === 'templates') {
        const res = await certificateApi.templates.list();
        setTemplates(res.data.results);
      } else {
        const res = await certificateApi.list();
        setCerts(res.data.results);
      }
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [tab]);

  const saveTemplate = async () => {
    if (!tForm.name) { toast.error('Name is required'); return; }
    try {
      if (editing) {
        await certificateApi.templates.update(editing, tForm);
        toast.success('Template updated');
      } else {
        await certificateApi.templates.create(tForm);
        toast.success('Template created');
      }
      setShowForm(false); setEditing(null); setTForm(emptyTemplate); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
  };

  const saveCert = async () => {
    if (!cForm.student) { toast.error('Student is required'); return; }
    if (!cForm.template) { toast.error('Template is required'); return; }
    try {
      if (editing) {
        await certificateApi.update(editing, cForm);
        toast.success('Certificate updated');
      } else {
        await certificateApi.create(cForm);
        toast.success('Certificate created');
      }
      setShowForm(false); setEditing(null); setCForm(newCert()); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
  };

  const issueCert = async (id: number) => {
    try { await certificateApi.issue(id); toast.success('Certificate issued'); load(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to issue'); }
  };

  const cancelCert = async (id: number) => {
    try { await certificateApi.cancel(id); toast.success('Certificate cancelled'); load(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to cancel'); }
  };

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const del = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (tab === 'templates') await certificateApi.templates.delete(deleteTarget.id);
      else await certificateApi.delete(deleteTarget.id);
      toast.success('Deleted'); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
    finally { setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null); }
  };

  const typeLabels: Record<string, string> = {
    TC: 'Transfer', CC: 'Character', BC: 'Birth', MC: 'Migration',
    SC: 'School Leaving', PROV: 'Provisional', BON: 'Bonafide',
    EXP: 'Experience', COND: 'Conduct', OTHER: 'Other',
  };

  const activeCount = tab === 'templates' ? templates.length : certs.length;

  const templateColumns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '📄' },
    { key: 'certificate_type', label: 'Type', render: (v: any) => typeLabels[v] || v || '—' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ];

  const certColumns: CuteColumn[] = [
    { key: 'certificate_no', label: 'Cert No', type: 'code' },
    { key: 'student_name', label: 'Student', render: (v: any) => `🧑‍🎓 ${v || '—'}` },
    { key: 'certificate_type', label: 'Type', render: (v: any) => typeLabels[v] || v || '—' },
    { key: 'issue_date', label: 'Issue Date', type: 'date' },
    {
      key: 'status_display', label: 'Status',
      render: (v: any, row: any) => {
        const status = v || row.status || '—';
        const emoji = status === 'issued' ? '✅' : status === 'cancelled' ? '🚫' : '📝';
        return `${emoji} ${status}`;
      },
    },
  ];

  const renderTemplates = () => (
    <CuteDataTable
      title="Certificate Templates"
      subtitle="Templates for TC, Character, Migration & more"
      icon="📄"
      theme={THEMES.sky}
      rows={templates}
      columns={templateColumns}
      searchKeys={['name', 'certificate_type']}
      searchPlaceholder="Search templates…"
      addLabel="Add New"
      onAdd={() => { setEditing(null); setTForm(emptyTemplate); setShowForm(true); }}
      onEdit={(t: any) => { setEditing(t.id); setTForm(t); setShowForm(true); }}
      onDelete={(t: any) => confirmDelete(t.id, t.name)}
      loading={loading}
      emptyHint="Create your first certificate template."
    />
  );

  const renderCerts = () => (
    <CuteDataTable
      title="Certificates"
      subtitle="Issued certificates for students"
      icon="🏅"
      theme={THEMES.sky}
      rows={certs}
      columns={certColumns}
      searchKeys={['certificate_no', 'student_name', 'certificate_type', 'issue_date', 'status_display']}
      searchPlaceholder="Search certificates…"
      addLabel="Add New"
      onAdd={() => { setEditing(null); setCForm(newCert()); setShowForm(true); }}
      onDelete={(c: any) => confirmDelete(c.id, c.certificate_no || 'Certificate')}
      extraActions={(c: any) => (
        <>
          {c.status === 'draft' && (
            <button onClick={() => issueCert(c.id)}
              className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">✅ Issue</button>
          )}
          {c.status !== 'cancelled' && (
            <button onClick={() => cancelCert(c.id)}
              className="px-3 py-1.5 text-xs font-bold text-amber-600 hover:bg-amber-50 rounded-xl transition-colors">✕ Cancel</button>
          )}
        </>
      )}
      loading={loading}
      emptyHint="Issue your first certificate."
    />
  );

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏅" title="Certificates"
        subtitle="Generate and manage student certificates — proud paper, happy parents 💙"
        badge={{ emoji: '📄', value: activeCount, label: tab === 'templates' ? 'Templates' : 'Certificates' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🏅" label="Certificates" value={certs.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="📄" label="Templates" value={templates.length} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Issued" value={certs.filter((c: any) => c.status === 'issued').length} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📝" label="Drafts" value={certs.filter((c: any) => c.status === 'draft').length} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="🚫" label="Cancelled" value={certs.filter((c: any) => c.status === 'cancelled').length} tint="bg-rose-400" />
      </div>

      <TabCards dense theme={THEMES.sky} cols="grid-cols-1 sm:grid-cols-2"
        tabs={[
          { key: 'certificates', label: 'Certificates', desc: 'Issue and manage certificates', emoji: '🏅', count: certs.length },
          { key: 'templates', label: 'Templates', desc: 'Create certificate templates', emoji: '📄', count: templates.length },
        ]}
        active={tab} onChange={k => setTab(k as Tab)} />

      {tab === 'templates' ? renderTemplates() : renderCerts()}

      {showForm && (
        <Modal theme={THEMES.sky}
          emoji={tab === 'templates' ? '📄' : '🏅'}
          title={`${editing ? 'Edit' : 'New'} ${tab === 'templates' ? 'Template' : 'Certificate'}`}
          subtitle={tab === 'templates' ? 'Design a reusable certificate layout' : 'Fill the student and issue details'}
          onClose={() => setShowForm(false)}
          footer={
            <ModalFooter theme={THEMES.sky} onCancel={() => setShowForm(false)}
              onSubmit={tab === 'templates' ? saveTemplate : saveCert}
              submitLabel={`✅ Save ${tab === 'templates' ? 'Template' : 'Certificate'}`} />
          }>
          {tab === 'templates' ? (
            <div className="space-y-4">
              <Field label="Name" required>
                <input value={tForm.name} onChange={e => setTForm({...tForm, name: e.target.value})} className={themeInputCls(THEMES.sky)} />
              </Field>
              <Field label="Type">
                <SearchableSelect value={tForm.certificate_type} onChange={(val) => setTForm({...tForm, certificate_type: val})}
                  options={Object.entries(typeLabels).map(([k,v]) => ({ value: k, label: v }))} />
              </Field>
              <Field label="Content (HTML with {'{{placeholders}}'})">
                <textarea value={tForm.content} onChange={e => setTForm({...tForm, content: e.target.value})}
                  className={`${themeInputCls(THEMES.sky)} h-32 resize-none`} />
              </Field>
              <ToggleRow checked={tForm.is_active} onChange={v => setTForm({...tForm, is_active: v})}
                title="Active" sub="Active templates can be used when issuing" />
            </div>
          ) : (
            <div className="space-y-4">
              <Field label="Student ID" required>
                <input type="number" value={cForm.student || ''} onChange={e => setCForm({...cForm, student: +e.target.value})}
                  className={themeInputCls(THEMES.sky)} />
              </Field>
              <Field label="Type">
                <SearchableSelect value={cForm.certificate_type} onChange={(val) => setCForm({...cForm, certificate_type: val})}
                  options={Object.entries(typeLabels).map(([k,v]) => ({ value: k, label: v }))} />
              </Field>
              <NepaliDateField label="Issue Date" value={cForm.issue_date_bs || ''} onChange={v => setCForm({...cForm, issue_date_bs: v})} onAdChange={v => setCForm(p => ({...p, issue_date: v}))} required />
              <Field label="Remarks">
                <textarea value={cForm.remarks} onChange={e => setCForm({...cForm, remarks: e.target.value})}
                  className={`${themeInputCls(THEMES.sky)} resize-none`} />
              </Field>
            </div>
          )}
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Certificate" deleting={deleting} onConfirm={del} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
