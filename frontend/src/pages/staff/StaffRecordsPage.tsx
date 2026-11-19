import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import toast from 'react-hot-toast';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { hrApi, academicYears } from '../../api';
import type {
  Employee, EmployeeQualification, EmployeeDocument, EmployeeTraining,
  PerformanceEvaluation, EmployeeContract, EmployeeTransfer, AssetAssignment,
  HRAsset, PerformanceCriterion, StaffDocumentType, TrainingType,
  ContractType, Department, Designation, AcademicYear,
} from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import SearchableSelect from '../../components/SearchableSelect';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, NoticeBar,
  Panel, SectionTitle, Th, Tr, Badge, LoadingState, EmptyState, StatusPill,
  Money, AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter,
  ACTION_GHOST,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const TD = 'px-3 py-2.5';
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

type TabKey =
  | 'qualifications' | 'documents' | 'trainings' | 'performances'
  | 'contracts' | 'transfers' | 'assets';

const TABS: { key: TabKey; label: string; emoji: string; desc: string }[] = [
  { key: 'qualifications', label: 'Qualifications', emoji: '🎓', desc: 'Degrees, boards & certifications' },
  { key: 'documents', label: 'Documents', emoji: '📄', desc: 'Identity papers & their validity' },
  { key: 'trainings', label: 'Training', emoji: '🎓', desc: 'Workshops, courses & hours' },
  { key: 'performances', label: 'Performance', emoji: '📈', desc: 'Evaluations & weighted scores' },
  { key: 'contracts', label: 'Contracts', emoji: '📜', desc: 'Terms, salary & renewals' },
  { key: 'transfers', label: 'Transfers', emoji: '🔄', desc: 'Promotion & transfer history' },
  { key: 'assets', label: 'Assets', emoji: '💻', desc: 'Issued items & returns' },
];

const TRANSFER_TYPES = [
  'Promotion', 'Transfer', 'Designation Change', 'Department Change', 'Demotion', 'Salary Revision',
];

const CONDITIONS = ['Good', 'Fair', 'Damaged', 'Lost', 'Under Repair'];

/** Both response shapes in play: a DRF page object, or a bare array. */
const rowsOf = <T,>(res: any): T[] => {
  const d = res?.data;
  if (Array.isArray(d)) return d as T[];
  if (Array.isArray(d?.results)) return d.results as T[];
  return [];
};

const dateOf = (v?: string | null) => v || '—';

const daysTone = (d?: number): 'slate' | 'rose' | 'amber' | 'sky' => {
  if (d === undefined || d === null) return 'slate';
  if (d <= 7) return 'rose';
  if (d <= 15) return 'amber';
  return 'sky';
};

const daysLabel = (d?: number) => {
  if (d === undefined || d === null) return '—';
  if (d < 0) return `${Math.abs(d)}d overdue`;
  if (d === 0) return 'Today';
  return `${d}d left`;
};

interface FormState { [key: string]: any }

const EMPTY_FORMS: Record<TabKey, FormState> = {
  qualifications: {
    qualification: '', board_university: '', institution: '', major_subject: '',
    passed_year: '', division_gpa: '', certificate_no: '', remarks: '',
  },
  documents: {
    document_type: 0, document_number: '', issue_date: '', expiry_date: '',
    issuing_authority: '', remarks: '',
  },
  trainings: {
    training_type: 0, name: '', organizer: '', trainer: '', location: '',
    start_date: '', end_date: '', duration_hours: 0, remarks: '',
  },
  performances: {
    academic_year: 0, period: '', scores: {} as Record<string, number>,
    remarks: '', recommendations: '', next_evaluation_date: '',
  },
  contracts: {
    contract_type: 0, contract_number: '', start_date: '', end_date: '',
    salary: 0, terms: '', is_renewed: false,
  },
  transfers: {
    transfer_type: 'Promotion', previous_designation: 0, new_designation: 0,
    previous_department: 0, new_department: 0, effective_date: '', reason: '', remarks: '',
  },
  assets: { asset: 0, employee: 0, assigned_date: '', condition_on_assign: 'Good', expected_return_date: '', remarks: '' },
};

export default function StaffRecordsPage() {
  const [tab, setTab] = useState<TabKey>('qualifications');
  const [staff, setStaff] = useState<Employee[]>([]);
  const [staffLoading, setStaffLoading] = useState(true);
  const [staffId, setStaffId] = useState<number>(0);

  // lookups
  const [docTypes, setDocTypes] = useState<StaffDocumentType[]>([]);
  const [trainingTypes, setTrainingTypes] = useState<TrainingType[]>([]);
  const [contractTypes, setContractTypes] = useState<ContractType[]>([]);
  const [criteria, setCriteria] = useState<PerformanceCriterion[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);

  // data per tab
  const [quals, setQuals] = useState<EmployeeQualification[]>([]);
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [trainings, setTrainings] = useState<EmployeeTraining[]>([]);
  const [perfs, setPerfs] = useState<PerformanceEvaluation[]>([]);
  const [contracts, setContracts] = useState<EmployeeContract[]>([]);
  const [transfers, setTransfers] = useState<EmployeeTransfer[]>([]);
  const [assignments, setAssignments] = useState<AssetAssignment[]>([]);
  const [assets, setAssets] = useState<HRAsset[]>([]);
  const [listLoading, setListLoading] = useState(false);

  // modal state
  const [modal, setModal] = useState<null | TabKey | 'asset' | 'return'>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({});
  const [saving, setSaving] = useState(false);
  const [returnTarget, setReturnTarget] = useState<AssetAssignment | null>(null);
  const [returnForm, setReturnForm] = useState({ returned_date: '', condition_on_return: 'Good', remarks: '' });

  const [showDelete, setShowDelete] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string; kind: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  /* ------------------------------ lookups ------------------------------ */

  useEffect(() => {
    setStaffLoading(true);
    hrApi.employees.list({ page_size: 200, ordering: 'first_name' })
      .then(r => {
        const list = rowsOf<Employee>(r);
        setStaff(list);
        // Auto-pick the first staff member so the file opens with data in it.
        setStaffId(id => id || list[0]?.id || 0);
      })
      .catch(() => setStaff([]))
      .finally(() => setStaffLoading(false));

    hrApi.documentTypes.list().then(r => setDocTypes(rowsOf<StaffDocumentType>(r))).catch(() => setDocTypes([]));
    hrApi.trainingTypes.list().then(r => setTrainingTypes(rowsOf<TrainingType>(r))).catch(() => setTrainingTypes([]));
    hrApi.contractTypes.list().then(r => setContractTypes(rowsOf<ContractType>(r))).catch(() => setContractTypes([]));
    hrApi.performanceCriteria.list().then(r => setCriteria(rowsOf<PerformanceCriterion>(r))).catch(() => setCriteria([]));
    hrApi.departments.list().then(r => setDepartments(rowsOf<Department>(r))).catch(() => setDepartments([]));
    hrApi.designations.list().then(r => setDesignations(rowsOf<Designation>(r))).catch(() => setDesignations([]));
    hrApi.assets.list({ page_size: 200 }).then(r => setAssets(rowsOf<HRAsset>(r))).catch(() => setAssets([]));
    academicYears.list().then(r => setYears(rowsOf<AcademicYear>(r))).catch(() => setYears([]));
  }, []);

  const staffOptions = useMemo(
    () => staff.map(s => ({ value: s.id, label: `${s.full_name || `${s.first_name} ${s.last_name}`} (${s.employee_code})` })),
    [staff]
  );
  const selectedStaff = useMemo(() => staff.find(s => s.id === staffId) || null, [staff, staffId]);

  /* ------------------------------- data -------------------------------- */

  const loadTab = useCallback((key: TabKey, employee: number) => {
    if (!employee) return;
    setListLoading(true);
    const p = { employee, page_size: 200 };
    const map: Record<TabKey, Promise<any>> = {
      qualifications: hrApi.qualifications.list(p),
      documents: hrApi.documents.list(p),
      trainings: hrApi.trainings.list(p),
      performances: hrApi.performances.list(p),
      contracts: hrApi.contracts.list(p),
      transfers: hrApi.transfers.list(p),
      assets: hrApi.assetAssignments.list(p),
    };
    map[key]
      .then(r => {
        const data = rowsOf<any>(r);
        if (key === 'qualifications') setQuals(data as EmployeeQualification[]);
        if (key === 'documents') setDocs(data as EmployeeDocument[]);
        if (key === 'trainings') setTrainings(data as EmployeeTraining[]);
        if (key === 'performances') setPerfs(data as PerformanceEvaluation[]);
        if (key === 'contracts') setContracts(data as EmployeeContract[]);
        if (key === 'transfers') setTransfers(data as EmployeeTransfer[]);
        if (key === 'assets') setAssignments(data as AssetAssignment[]);
      })
      .catch(() => {
        if (key === 'qualifications') setQuals([]);
        if (key === 'documents') setDocs([]);
        if (key === 'trainings') setTrainings([]);
        if (key === 'performances') setPerfs([]);
        if (key === 'contracts') setContracts([]);
        if (key === 'transfers') setTransfers([]);
        if (key === 'assets') setAssignments([]);
      })
      .finally(() => setListLoading(false));
  }, []);

  useEffect(() => {
    if (!staffId) {
      setQuals([]); setDocs([]); setTrainings([]); setPerfs([]);
      setContracts([]); setTransfers([]); setAssignments([]);
      return;
    }
    loadTab(tab, staffId);
  }, [tab, staffId, loadTab]);

  /* ------------------------------ helpers ------------------------------ */

  const openCreate = (key: TabKey) => {
    setEditing(null);
    const base: FormState = { ...EMPTY_FORMS[key] };
    if (key === 'assets') base.employee = staffId;
    setForm(base);
    setModal(key);
  };

  const openEdit = (key: TabKey, record: any) => {
    setEditing(record.id);
    const next: FormState = { ...EMPTY_FORMS[key] };
    Object.keys(EMPTY_FORMS[key]).forEach(k => {
      if (record[k] !== undefined && record[k] !== null) next[k] = record[k];
    });
    if (key === 'assets' || key === 'transfers') next.employee = staffId;
    // `overall_score` is server-computed: read-only here, shown back to the user.
    if (key === 'performances') next.overall_score = record.overall_score;
    setForm(next);
    setModal(key);
  };

  const setF = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

  const askDelete = (kind: string, id: number, name: string) => {
    setDeleteTarget({ id, name, kind });
    setShowDelete(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { id, kind } = deleteTarget;
    try {
      if (kind === 'qualification') await hrApi.qualifications.delete(id);
      if (kind === 'document') await hrApi.documents.delete(id);
      if (kind === 'training') await hrApi.trainings.delete(id);
      if (kind === 'performance') await hrApi.performances.delete(id);
      if (kind === 'contract') await hrApi.contracts.delete(id);
      if (kind === 'assignment') await hrApi.assetAssignments.delete(id);
      if (kind === 'asset') await hrApi.assets.delete(id);
      toast.success('Deleted 🗑️');
      setShowDelete(false);
      setDeleteTarget(null);
      if (kind === 'asset') {
        hrApi.assets.list({ page_size: 200 }).then(r => setAssets(rowsOf<HRAsset>(r))).catch(() => {});
      } else if (staffId) {
        loadTab(tab, staffId);
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Failed to delete');
    } finally {
      setDeleting(false);
    }
  };

  const errMsg = (e: any, fallback: string) => {
    const d = e?.response?.data;
    if (d && typeof d === 'object') {
      return Object.entries(d).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ') || fallback;
    }
    return fallback;
  };

  const RECORD_TABS: TabKey[] = ['qualifications', 'documents', 'trainings', 'performances', 'contracts', 'transfers', 'assets'];

  const submit = async () => {
    const key = modal as string;
    if (!key || !RECORD_TABS.includes(key as TabKey)) return;
    const recordTab = key as TabKey;
    if (!staffId) { toast.error('Pick a staff member first'); return; }

    setSaving(true);
    try {
      const payload: any = { ...form, employee: staffId };
      // Drop empty strings / zero selects so the DRF serializer keeps its defaults.
      Object.keys(payload).forEach(k => {
        if (payload[k] === '' || payload[k] === undefined) delete payload[k];
        if (recordTab !== 'performances' && payload[k] === 0) delete payload[k];
      });
      if (recordTab === 'performances') {
        if (!form.period) { toast.error('Evaluation period is required'); setSaving(false); return; }
        const scores: Record<string, number> = {};
        criteria.forEach(c => {
          const v = Number((form.scores || {})[c.code]);
          if (!Number.isNaN(v) && v > 0) scores[c.code] = v;
        });
        if (Object.keys(scores).length === 0) { toast.error('Enter at least one criterion score'); setSaving(false); return; }
        payload.scores = scores;
        delete payload.overall_score; // the backend derives the weighted total
      }

      const api: Record<TabKey, any> = {
        qualifications: hrApi.qualifications,
        documents: hrApi.documents,
        trainings: hrApi.trainings,
        performances: hrApi.performances,
        contracts: hrApi.contracts,
        transfers: hrApi.transfers,
        assets: hrApi.assetAssignments,
      };
      if (editing) await api[recordTab].update(editing, payload);
      else await api[recordTab].create(payload);
      toast.success(editing ? 'Record updated 🎉' : 'Record added 🎉');
      setModal(null);
      loadTab(recordTab, staffId);
    } catch (e: any) {
      toast.error(errMsg(e, 'Failed to save record'));
    } finally {
      setSaving(false);
    }
  };

  const submitAssetRecord = async () => {
    setSaving(true);
    try {
      await hrApi.assets.create({ ...form, is_active: true });
      toast.success('Asset added 📦');
      setModal(null);
      hrApi.assets.list({ page_size: 200 }).then(r => setAssets(rowsOf<HRAsset>(r))).catch(() => {});
    } catch (e: any) {
      toast.error(errMsg(e, 'Failed to add asset'));
    } finally { setSaving(false); }
  };

  const submitReturn = async () => {
    if (!returnTarget) return;
    setSaving(true);
    try {
      await hrApi.assetAssignments.returnAsset(returnTarget.id, {
        returned_date: returnForm.returned_date || undefined,
        condition_on_return: returnForm.condition_on_return,
        remarks: returnForm.remarks,
      });
      toast.success('Asset returned ✅');
      setModal(null);
      setReturnTarget(null);
      loadTab('assets', staffId);
      hrApi.assets.list({ page_size: 200 }).then(r => setAssets(rowsOf<HRAsset>(r))).catch(() => {});
    } catch (e: any) {
      toast.error(errMsg(e, 'Failed to return asset'));
    } finally { setSaving(false); }
  };

  /* ------------------------------ counts ------------------------------- */

  const counts: Record<TabKey, number> = {
    qualifications: quals.length, documents: docs.length, trainings: trainings.length,
    performances: perfs.length, contracts: contracts.length, transfers: transfers.length,
    assets: assignments.filter(a => !a.returned_date).length,
  };

  const criterionChart = useMemo(
    () => criteria.map(c => ({ name: c.name, max: Number(c.max_score || 0), weight: Number(c.weight || 0) })),
    [criteria]
  );

  const expiredDocCount = docs.filter(x => x.is_expired).length;
  const expiringDocCount = docs.filter(x => x.is_expiring_soon && !x.is_expired).length;
  const openContractCount = contracts.filter(c => (c.days_to_expiry ?? 999) <= 30).length;

  const shell = (body: ReactNode) => (
    <div className="animate-fadeIn space-y-2.5 max-w-7xl mx-auto">
      <PageHeader dense theme={theme} emoji="🗂️" title="Staff Records"
        subtitle="Qualifications, documents, training, reviews, contracts & assets — one staff file at a time 📚"
        badge={{ emoji: selectedStaff ? '👤' : '👥', value: selectedStaff ? (selectedStaff.employee_code || '—') : staff.length, label: selectedStaff ? 'Selected' : 'Staff' }} />

      <Panel className="p-2.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-auto sm:min-w-[300px] flex-1">
            <Field label="👤 Staff Member" required hint={staffLoading ? 'Loading staff list…' : 'Every record below is filtered to this person.'}>
              <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={staffId} onChange={(v) => setStaffId(Number(v) || 0)}
                options={[{ value: 0, label: '— Select a staff member —' }, ...staffOptions]}
                placeholder="Search staff by name or code" />
            </Field>
          </div>
          {selectedStaff && (
            <div className="flex flex-wrap items-center gap-1.5 pb-1.5">
              <Badge tone="sky">🏢 {selectedStaff.department_name || 'No dept'}</Badge>
              <Badge tone="indigo">🎖️ {selectedStaff.designation_name || 'No designation'}</Badge>
              <StatusPill active={!!selectedStaff.is_active} />
            </div>
          )}
        </div>
      </Panel>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <StatCard dense theme={theme} emoji="🎓" label="Qualifications" value={counts.qualifications} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📄" label="Documents" value={counts.documents} tint="bg-indigo-400"
          hint={expiredDocCount > 0 ? `${expiredDocCount} expired` : expiringDocCount > 0 ? `${expiringDocCount} expiring` : 'all valid'} />
        <StatCard dense theme={theme} emoji="🎓" label="Trainings" value={counts.trainings} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📜" label="Contracts" value={counts.contracts} tint="bg-emerald-400"
          hint={openContractCount > 0 ? `${openContractCount} expiring soon` : 'all in date'} />
        <StatCard dense theme={theme} emoji="💻" label="Assets Held" value={counts.assets} tint="bg-amber-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7"
        tabs={TABS.map(t => ({ key: t.key, label: t.label, desc: t.desc, emoji: t.emoji, count: counts[t.key] }))}
        active={tab} onChange={k => setTab(k as TabKey)} />

      {!staffId ? (
        <Panel>
          <EmptyState theme={theme} emoji="👤" title="Pick a staff member to begin"
            hint="Every sub-record on this page hangs off one employee. Choose someone above and their file opens here."
            actionLabel={staffLoading ? 'Loading staff…' : 'Reload staff'} onAction={() => {
              setStaffLoading(true);
              hrApi.employees.list({ page_size: 200, ordering: 'first_name' })
                .then(r => setStaff(rowsOf<Employee>(r))).catch(() => setStaff([])).finally(() => setStaffLoading(false));
            }} />
        </Panel>
      ) : (
        body
      )}
    </div>
  );

  /* ==================== QUALIFICATIONS ==================== */
  const qualificationsBody = (
    <>
      <SectionTitle emoji="🎓" title="Qualifications"
        sub={`${quals.length} qualification${quals.length === 1 ? '' : 's'} on file`}
        right={<AddButton theme={theme} onClick={() => openCreate('qualifications')} label="Add Qualification" />} />
      <Panel>
        {listLoading ? <LoadingState theme={theme} label="Loading qualifications…" />
          : quals.length === 0 ? (
            <EmptyState theme={theme} emoji="🎓" title="No qualifications recorded"
              hint="Add degrees, boards and certifications to build this staff member's academic file."
              actionLabel="Add Qualification" onAction={() => openCreate('qualifications')} />
          ) : (
            <div className="overflow-x-auto px-2 py-1">
              <table className="cute-table w-full text-xs">
                <thead className="border-0 bg-transparent">
                  <tr>
                    <Th dense>Qualification</Th><Th dense className="hidden md:table-cell">Board / University</Th>
                    <Th dense className="hidden lg:table-cell">Institution</Th><Th dense className="hidden lg:table-cell">Major Subject</Th>
                    <Th dense>Passed</Th><Th dense>Division / GPA</Th><Th dense className="hidden xl:table-cell">Certificate</Th>
                    <Th dense align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {quals.map(q => (
                    <Tr key={q.id} theme={theme}>
                      <td className={`${TD} font-bold text-slate-700`}>{q.qualification || '—'}</td>
                      <td className={`${TD} text-slate-500 hidden md:table-cell truncate max-w-[150px]`}>{q.board_university || '—'}</td>
                      <td className={`${TD} text-slate-500 hidden lg:table-cell truncate max-w-[150px]`}>{q.institution || '—'}</td>
                      <td className={`${TD} text-slate-500 hidden lg:table-cell truncate max-w-[130px]`}>{q.major_subject || '—'}</td>
                      <td className={`${TD} font-mono text-slate-500`}>{q.passed_year || '—'}</td>
                      <td className={TD}><Badge tone="sky">{q.division_gpa || '—'}</Badge></td>
                      <td className={`${TD} text-slate-500 font-mono text-[10px] hidden xl:table-cell`}>{q.certificate_no || '—'}</td>
                      <td className={TD}>
                        <RowActions onEdit={() => openEdit('qualifications', q)}
                          onDelete={() => askDelete('qualification', q.id, q.qualification || 'Qualification')} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Panel>
    </>
  );

  /* ==================== DOCUMENTS ==================== */
  const documentsBody = (
    <>
      <SectionTitle emoji="📄" title="Staff Documents"
        sub={`${docs.length} document${docs.length === 1 ? '' : 's'} · ${expiredDocCount} expired · ${expiringDocCount} expiring soon`}
        right={<AddButton theme={theme} onClick={() => openCreate('documents')} label="Add Document" />} />
      {(expiredDocCount > 0 || expiringDocCount > 0) && (
        <NoticeBar tone={expiredDocCount > 0 ? 'rose' : 'amber'} emoji="⏳">
          {expiredDocCount > 0 && <span>{expiredDocCount} expired. </span>}
          {expiringDocCount > 0 && <span>{expiringDocCount} expiring soon — renew before they lapse.</span>}
        </NoticeBar>
      )}
      <Panel>
        {listLoading ? <LoadingState theme={theme} label="Loading documents…" />
          : docs.length === 0 ? (
            <EmptyState theme={theme} emoji="📄" title="No documents on file"
              hint="Upload citizenship, licence and identity papers to keep the compliance trail complete."
              actionLabel="Add Document" onAction={() => openCreate('documents')} />
          ) : (
            <div className="overflow-x-auto px-2 py-1">
              <table className="cute-table w-full text-xs">
                <thead className="border-0 bg-transparent">
                  <tr>
                    <Th dense>Type</Th><Th dense className="hidden sm:table-cell">Number</Th>
                    <Th dense>Issued</Th><Th dense>Expires</Th><Th dense className="hidden lg:table-cell">Authority</Th>
                    <Th dense>Status</Th><Th dense align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map(dd => (
                    <Tr key={dd.id} theme={theme}>
                      <td className={`${TD} font-bold text-slate-700`}>{dd.document_type_name || '—'}</td>
                      <td className={`${TD} text-slate-500 font-mono text-[11px] hidden sm:table-cell`}>{dd.document_number || '—'}</td>
                      <td className={`${TD} text-slate-500 font-mono text-xs`}>{dateOf(dd.issue_date)}</td>
                      <td className={`${TD} text-slate-500 font-mono text-xs`}>{dateOf(dd.expiry_date)}</td>
                      <td className={`${TD} text-slate-500 truncate max-w-[160px] hidden lg:table-cell`}>{dd.issuing_authority || '—'}</td>
                      <td className={TD}>
                        <div className="flex flex-wrap gap-1">
                          {dd.is_expired && <Badge tone="rose">❌ Expired</Badge>}
                          {dd.is_expiring_soon && !dd.is_expired && <Badge tone="amber">⚠️ Expiring</Badge>}
                          {!dd.is_expired && !dd.is_expiring_soon && <Badge tone="emerald">✅ Valid</Badge>}
                        </div>
                      </td>
                      <td className={TD}>
                        <RowActions onEdit={() => openEdit('documents', dd)}
                          onDelete={() => askDelete('document', dd.id, dd.document_type_name || 'Document')} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Panel>
    </>
  );

  /* ==================== TRAININGS ==================== */
  const trainingsBody = (
    <>
      <SectionTitle emoji="🎓" title="Training & Development"
        sub={`${trainings.length} training record${trainings.length === 1 ? '' : 's'}`}
        right={<AddButton theme={theme} onClick={() => openCreate('trainings')} label="Add Training" />} />
      <Panel>
        {listLoading ? <LoadingState theme={theme} label="Loading trainings…" />
          : trainings.length === 0 ? (
            <EmptyState theme={theme} emoji="🎓" title="No training recorded"
              hint="Log workshops, certifications and CPD hours to keep development plans current."
              actionLabel="Add Training" onAction={() => openCreate('trainings')} />
          ) : (
            <div className="overflow-x-auto px-2 py-1">
              <table className="cute-table w-full text-xs">
                <thead className="border-0 bg-transparent">
                  <tr>
                    <Th dense>Training</Th><Th dense className="hidden sm:table-cell">Type</Th>
                    <Th dense className="hidden lg:table-cell">Organizer</Th><Th dense className="hidden lg:table-cell">Trainer</Th>
                    <Th dense className="hidden xl:table-cell">Location</Th><Th dense>Dates</Th>
                    <Th dense align="right">Hours</Th><Th dense align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {trainings.map(t => (
                    <Tr key={t.id} theme={theme}>
                      <td className={`${TD} font-bold text-slate-700 truncate max-w-[200px]`}>{t.name || '—'}</td>
                      <td className={`${TD} hidden sm:table-cell`}><Badge tone="violet">{t.training_type_name || '—'}</Badge></td>
                      <td className={`${TD} text-slate-500 truncate max-w-[140px] hidden lg:table-cell`}>{t.organizer || '—'}</td>
                      <td className={`${TD} text-slate-500 truncate max-w-[130px] hidden lg:table-cell`}>{t.trainer || '—'}</td>
                      <td className={`${TD} text-slate-500 truncate max-w-[110px] hidden xl:table-cell`}>{t.location || '—'}</td>
                      <td className={`${TD} text-slate-500 font-mono text-[10px] whitespace-nowrap`}>
                        {dateOf(t.start_date)}{t.end_date ? ` → ${t.end_date}` : ''}
                      </td>
                      <td className={`${TD} text-right font-mono font-bold text-sky-600`}>{Number(t.duration_hours || 0)}</td>
                      <td className={TD}>
                        <RowActions onEdit={() => openEdit('trainings', t)}
                          onDelete={() => askDelete('training', t.id, t.name || 'Training')} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Panel>
    </>
  );

  /* ==================== PERFORMANCE ==================== */
  const performancesBody = (
    <>
      <SectionTitle emoji="📈" title="Performance Evaluations"
        sub={`${perfs.length} review${perfs.length === 1 ? '' : 's'} · overall score is calculated by the server`}
        right={<AddButton theme={theme} onClick={() => openCreate('performances')} label="Add Evaluation" />} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <div className="lg:col-span-2 space-y-2.5">
          <Panel>
            {listLoading ? <LoadingState theme={theme} label="Loading evaluations…" />
              : perfs.length === 0 ? (
                <EmptyState theme={theme} emoji="📈" title="No evaluations yet"
                  hint="Score each configured criterion and the backend computes the weighted overall score."
                  actionLabel="Add Evaluation" onAction={() => openCreate('performances')} />
              ) : (
                <div className="overflow-x-auto px-2 py-1">
                  <table className="cute-table w-full text-xs">
                    <thead className="border-0 bg-transparent">
                      <tr>
                        <Th dense>Period</Th><Th dense className="hidden sm:table-cell">Session</Th>
                        <Th dense className="hidden lg:table-cell">Evaluator</Th>
                        <Th dense align="right">Overall</Th><Th dense className="hidden md:table-cell">Next Review</Th>
                        <Th dense className="hidden xl:table-cell">Recommendation</Th>
                        <Th dense align="right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {perfs.map(p => {
                        const pct = p.overall_score ? Math.min(100, (Number(p.overall_score) / 5) * 100) : 0;
                        return (
                          <Tr key={p.id} theme={theme}>
                            <td className={TD}>
                              <p className="font-bold text-slate-700">{p.period || '—'}</p>
                              <div className="w-24 h-1.5 bg-slate-100 rounded-full mt-1">
                                <div className="h-1.5 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500" style={{ width: `${pct}%` }} />
                              </div>
                            </td>
                            <td className={`${TD} text-slate-500 text-xs hidden sm:table-cell`}>{p.academic_year_name || '—'}</td>
                            <td className={`${TD} text-slate-500 text-xs truncate max-w-[130px] hidden lg:table-cell`}>{p.evaluator_name || '—'}</td>
                            <td className={`${TD} text-right`}>
                              <Badge tone={Number(p.overall_score) >= 4 ? 'emerald' : Number(p.overall_score) >= 3 ? 'sky' : 'amber'}>
                                {Number(p.overall_score || 0).toFixed(2)}
                              </Badge>
                            </td>
                            <td className={`${TD} text-slate-500 font-mono text-[10px] hidden md:table-cell`}>{dateOf(p.next_evaluation_date)}</td>
                            <td className={`${TD} text-slate-500 truncate max-w-[160px] hidden xl:table-cell`}>{p.recommendations || '—'}</td>
                            <td className={TD}>
                              <RowActions onEdit={() => openEdit('performances', p)}
                                onDelete={() => askDelete('performance', p.id, p.period || 'Evaluation')} />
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
        <Panel className="p-4">
          <SectionTitle emoji="🎯" title="Scoring Criteria" sub="Weights and maximums from HR setup" />
          {criterionChart.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-10">No active criteria configured yet.</p>
          ) : (
            <div className="h-56 mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={criterionChart} margin={{ top: 4, right: 8, left: -20, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 9 }} stroke="#94a3b8" interval={0} angle={-20} textAnchor="end" height={62} />
                  <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" />
                  <Tooltip formatter={(value: any) => [`${Number(value)}`, 'Max score']} />
                  <Bar dataKey="max" name="Max score" fill="url(#critGrad)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  <defs>
                    <linearGradient id="critGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#818cf8" />
                      <stop offset="100%" stopColor="#4f46e5" />
                    </linearGradient>
                  </defs>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>
    </>
  );

  /* ==================== CONTRACTS ==================== */
  const contractsBody = (
    <>
      <SectionTitle emoji="📜" title="Employment Contracts"
        sub={`${contracts.length} contract${contracts.length === 1 ? '' : 's'} on record`}
        right={<AddButton theme={theme} onClick={() => openCreate('contracts')} label="Add Contract" />} />
      <Panel>
        {listLoading ? <LoadingState theme={theme} label="Loading contracts…" />
          : contracts.length === 0 ? (
            <EmptyState theme={theme} emoji="📜" title="No contracts recorded"
              hint="Add the current contract to track tenure, salary and renewal deadlines."
              actionLabel="Add Contract" onAction={() => openCreate('contracts')} />
          ) : (
            <div className="overflow-x-auto px-2 py-1">
              <table className="cute-table w-full text-xs">
                <thead className="border-0 bg-transparent">
                  <tr>
                    <Th dense>Contract No</Th><Th dense className="hidden sm:table-cell">Type</Th>
                    <Th dense>Period</Th><Th dense align="right">Salary</Th>
                    <Th dense className="hidden lg:table-cell">Terms</Th><Th dense>Expiry</Th>
                    <Th dense align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {contracts.map(c => (
                    <Tr key={c.id} theme={theme}>
                      <td className={`${TD} font-mono text-[11px] font-bold text-slate-700`}>{c.contract_number || '—'}</td>
                      <td className={`${TD} hidden sm:table-cell`}><Badge tone="violet">{c.contract_type_name || '—'}</Badge></td>
                      <td className={`${TD} text-slate-500 font-mono text-[10px] whitespace-nowrap`}>
                        {dateOf(c.start_date)} → {dateOf(c.end_date)}
                      </td>
                      <td className={`${TD} text-right`}><Money value={c.salary} /></td>
                      <td className={`${TD} text-slate-500 truncate max-w-[170px] hidden lg:table-cell`}>{c.terms || '—'}</td>
                      <td className={TD}>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone={daysTone(c.days_to_expiry)}>{daysLabel(c.days_to_expiry)}</Badge>
                          {c.is_renewed && <Badge tone="emerald">🔁 Renewed</Badge>}
                        </div>
                      </td>
                      <td className={TD}>
                        <RowActions onEdit={() => openEdit('contracts', c)}
                          onDelete={() => askDelete('contract', c.id, c.contract_number || 'Contract')} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Panel>
    </>
  );

  /* ==================== TRANSFERS (append-only) ==================== */
  const transfersBody = (
    <>
      <SectionTitle emoji="🔄" title="Promotions & Transfers"
        sub={`${transfers.length} history entr${transfers.length === 1 ? 'y' : 'ies'} · append-only, never rewritten`}
        right={<AddButton theme={theme} onClick={() => openCreate('transfers')} label="Record Change" />} />
      <NoticeBar tone="sky" emoji="🔒">
        This timeline is permanent history. Records can be added but never edited or deleted — a past move stays exactly as it happened.
      </NoticeBar>
      <Panel className="p-4">
        {listLoading ? <LoadingState theme={theme} label="Loading history…" />
          : transfers.length === 0 ? (
            <EmptyState theme={theme} emoji="🔄" title="No promotions or transfers yet"
              hint="Record a change of designation, department or role to start the timeline."
              actionLabel="Record Change" onAction={() => openCreate('transfers')} />
          ) : (
            <ol className="relative border-l-2 border-slate-100 ml-3 space-y-4">
              {[...transfers].sort((a, b) => String(b.effective_date).localeCompare(String(a.effective_date))).map(t => (
                <li key={t.id} className="ml-6 relative">
                  <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-gradient-to-br from-sky-500 to-indigo-500 ring-4 ring-white shadow-md" />
                  <div className="bg-white/80 border border-slate-100 rounded-2xl p-3.5 hover:border-sky-200 hover:shadow-md transition-all">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Badge tone="indigo">{t.transfer_type || '—'}</Badge>
                      <span className="text-[11px] font-mono font-bold text-slate-500">{dateOf(t.effective_date)}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">From</p>
                        <p className="text-xs font-bold text-slate-600">{t.previous_designation_name || '—'}</p>
                        <p className="text-[11px] text-slate-400">{t.previous_department_name || 'No department'}</p>
                      </div>
                      <div className="rounded-xl bg-gradient-to-br from-sky-50 to-indigo-50 p-2.5">
                        <p className="text-[10px] font-extrabold text-sky-500 uppercase tracking-wider">To</p>
                        <p className="text-xs font-bold text-sky-700">{t.new_designation_name || '—'}</p>
                        <p className="text-[11px] text-sky-500">{t.new_department_name || 'No department'}</p>
                      </div>
                    </div>
                    {t.reason && <p className="text-[11px] text-slate-500 mt-2.5">💬 {t.reason}</p>}
                    {t.remarks && <p className="text-[10px] text-slate-400 mt-1">📝 {t.remarks}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
      </Panel>
    </>
  );

  /* ==================== ASSETS ==================== */
  const assetsBody = (
    <>
      <SectionTitle emoji="💻" title="Assigned Assets"
        sub={`${assignments.filter(a => !a.returned_date).length} currently held · ${assignments.filter(a => a.returned_date).length} returned`}
        right={
          <div className="flex items-center gap-2">
            <button onClick={() => { setEditing(null); setForm({ name: '', asset_code: '', category: '', description: '' }); setModal('asset'); }}
              className="px-3.5 py-1.5 bg-white/80 border border-sky-200 text-sky-600 text-sm font-bold rounded-2xl shadow-sm hover:bg-sky-50 transition-all">
              📦 Add Asset
            </button>
            <AddButton theme={theme} onClick={() => openCreate('assets')} label="Assign Asset" />
          </div>
        } />

      <Panel>
        {listLoading ? <LoadingState theme={theme} label="Loading assets…" />
          : assignments.length === 0 ? (
            <EmptyState theme={theme} emoji="💻" title="No assets issued"
              hint="Laptops, phones, ID cards and keys issued to this staff member appear here."
              actionLabel="Assign Asset" onAction={() => openCreate('assets')} />
          ) : (
            <div className="overflow-x-auto px-2 py-1">
              <table className="cute-table w-full text-xs">
                <thead className="border-0 bg-transparent">
                  <tr>
                    <Th dense>Asset</Th><Th dense className="hidden sm:table-cell">Code</Th>
                    <Th dense>Assigned</Th><Th dense className="hidden md:table-cell">Condition</Th>
                    <Th dense className="hidden lg:table-cell">Expected</Th><Th dense>Returned</Th>
                    <Th dense align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map(a => (
                    <Tr key={a.id} theme={theme}>
                      <td className={`${TD} font-bold text-slate-700 truncate max-w-[190px]`}>{a.asset_name || '—'}</td>
                      <td className={`${TD} font-mono text-[10px] text-slate-500 hidden sm:table-cell`}>{a.asset_code || '—'}</td>
                      <td className={`${TD} text-slate-500 font-mono text-xs`}>{dateOf(a.assigned_date)}</td>
                      <td className={`${TD} hidden md:table-cell`}><Badge tone="sky">{a.condition_on_assign || '—'}</Badge></td>
                      <td className={`${TD} text-slate-500 font-mono text-[10px] hidden lg:table-cell`}>{dateOf(a.expected_return_date)}</td>
                      <td className={TD}>
                        {a.returned_date
                          ? <Badge tone="emerald">✅ {a.returned_date}</Badge>
                          : <Badge tone="amber">🔒 Held</Badge>}
                      </td>
                      <td className={TD}>
                        <RowActions
                          extra={
                            !a.returned_date ? (
                              <button title="Return asset" onClick={() => { setReturnTarget(a); setReturnForm({ returned_date: '', condition_on_return: 'Good', remarks: '' }); setModal('return'); }}
                                className={ACTION_GHOST}>↩️</button>
                            ) : undefined
                          }
                          onDelete={() => askDelete('assignment', a.id, a.asset_name || 'Assignment')} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Panel>

      <SectionTitle emoji="📦" title="Asset Register"
        sub={`${assets.length} asset${assets.length === 1 ? '' : 's'} in the school inventory`} />
      <Panel>
        {assets.length === 0 ? (
          <EmptyState theme={theme} emoji="📦" title="No assets registered"
            hint="Add laptops, phones, ID cards or keys before issuing them to staff."
            actionLabel="Add Asset" onAction={() => { setEditing(null); setForm({ name: '', asset_code: '', category: '', description: '' }); setModal('asset'); }} />
        ) : (
          <div className="overflow-x-auto px-2 py-1">
            <table className="cute-table w-full text-xs">
              <thead className="border-0 bg-transparent">
                <tr>
                  <Th dense>Asset</Th><Th dense>Code</Th><Th dense className="hidden sm:table-cell">Category</Th>
                  <Th dense className="hidden lg:table-cell">Assigned To</Th><Th dense>Status</Th>
                  <Th dense align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {assets.map(a => (
                  <Tr key={a.id} theme={theme}>
                    <td className={`${TD} font-bold text-slate-700`}>
                      {a.name}
                      {a.description && <p className="text-[10px] text-slate-400 font-normal truncate max-w-[220px]">{a.description}</p>}
                    </td>
                    <td className={`${TD} font-mono text-[10px] text-slate-500`}>{a.asset_code || '—'}</td>
                    <td className={`${TD} text-slate-500 hidden sm:table-cell`}><Badge tone="violet">{a.category || '—'}</Badge></td>
                    <td className={`${TD} text-slate-500 truncate max-w-[170px] hidden lg:table-cell`}>{a.assigned_to || '—'}</td>
                    <td className={TD}>
                      {a.is_assigned ? <Badge tone="amber">🔒 Assigned</Badge> : <Badge tone="emerald">✅ Available</Badge>}
                    </td>
                    <td className={TD}>
                      <RowActions onDelete={() => askDelete('asset', a.id, a.name || 'Asset')} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );

  const body = tab === 'qualifications' ? qualificationsBody
    : tab === 'documents' ? documentsBody
      : tab === 'trainings' ? trainingsBody
        : tab === 'performances' ? performancesBody
          : tab === 'contracts' ? contractsBody
            : tab === 'transfers' ? transfersBody
              : assetsBody;

  /* ========================= MODAL: RECORDS ========================= */
  const formModalKey = modal && modal !== 'asset' && modal !== 'return' ? (modal as TabKey) : null;

  return (
    <>
      {shell(body)}

      {/* -------- Qualification -------- */}
      {formModalKey === 'qualifications' && (
        <Modal wide theme={theme} emoji="🎓" title={editing ? 'Edit Qualification' : 'Add Qualification'}
          subtitle="Academic record for this staff member" onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submit}
            submitLabel={editing ? '💾 Update' : '➕ Add'} />}>
          <div className="space-y-2.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="📚">Qualification</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Qualification" required>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.qualification || ''} onChange={e => setF('qualification', e.target.value)} placeholder="e.g. Bachelor of Education" />
                </Field>
                <Field label="Board / University" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.board_university || ''} onChange={e => setF('board_university', e.target.value)} placeholder="e.g. Tribhuvan University" />
                </Field>
                <Field label="Institution" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.institution || ''} onChange={e => setF('institution', e.target.value)} placeholder="e.g. Shanker Dev Campus" />
                </Field>
                <Field label="Major Subject" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.major_subject || ''} onChange={e => setF('major_subject', e.target.value)} placeholder="e.g. Mathematics" />
                </Field>
                <Field label="Passed Year" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.passed_year || ''} onChange={e => setF('passed_year', e.target.value)} placeholder="e.g. 2075" />
                </Field>
                <Field label="Division / GPA" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.division_gpa || ''} onChange={e => setF('division_gpa', e.target.value)} placeholder="e.g. First Division / 3.6" />
                </Field>
                <Field label="Certificate No" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.certificate_no || ''} onChange={e => setF('certificate_no', e.target.value)} placeholder="e.g. TU-2075-00123" />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Remarks" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.remarks || ''} onChange={e => setF('remarks', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- Document -------- */}
      {formModalKey === 'documents' && (
        <Modal wide theme={theme} emoji="📄" title={editing ? 'Edit Document' : 'Add Document'}
          subtitle="Identity paper or official record" onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submit}
            submitLabel={editing ? '💾 Update' : '➕ Add'} />}>
          <div className="space-y-2.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🪪">Document Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Document Type" required>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.document_type || 0}
                    onChange={v => setF('document_type', Number(v) || 0)}
                    options={[{ value: 0, label: '— Select type —' }, ...docTypes.map(t => ({ value: t.id, label: t.name }))]} />
                </Field>
                <Field label="Document Number" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.document_number || ''} onChange={e => setF('document_number', e.target.value)} placeholder="e.g. 12-34-56-778" />
                </Field>
                <Field label="Issue Date" dense>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.issue_date || ''} onChange={e => setF('issue_date', e.target.value)} />
                </Field>
                <Field label="Expiry Date" hint="Leave blank if the document never expires.">
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.expiry_date || ''} onChange={e => setF('expiry_date', e.target.value)} />
                </Field>
                <Field label="Issuing Authority" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.issuing_authority || ''} onChange={e => setF('issuing_authority', e.target.value)} placeholder="e.g. Ward Office" />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Remarks" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.remarks || ''} onChange={e => setF('remarks', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- Training -------- */}
      {formModalKey === 'trainings' && (
        <Modal wide theme={theme} emoji="🎓" title={editing ? 'Edit Training' : 'Add Training'}
          subtitle="Workshop, course or certification" onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submit}
            submitLabel={editing ? '💾 Update' : '➕ Add'} />}>
          <div className="space-y-2.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🧑‍🏫">Training Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Training Name" required>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name || ''} onChange={e => setF('name', e.target.value)} placeholder="e.g. Inclusive Education Workshop" />
                </Field>
                <Field label="Training Type" dense>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.training_type || 0}
                    onChange={v => setF('training_type', Number(v) || 0)}
                    options={[{ value: 0, label: '— Select type —' }, ...trainingTypes.map(t => ({ value: t.id, label: t.name }))]} />
                </Field>
                <Field label="Organizer" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.organizer || ''} onChange={e => setF('organizer', e.target.value)} placeholder="e.g. Department of Education" />
                </Field>
                <Field label="Trainer" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.trainer || ''} onChange={e => setF('trainer', e.target.value)} placeholder="e.g. Ram Bahadur Shrestha" />
                </Field>
                <Field label="Location" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.location || ''} onChange={e => setF('location', e.target.value)} placeholder="e.g. Pokhara" />
                </Field>
                <Field label="Duration (hours)" dense>
                  <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.duration_hours ?? 0} onChange={e => setF('duration_hours', Number(e.target.value) || 0)} />
                </Field>
                <Field label="Start Date" dense>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.start_date || ''} onChange={e => setF('start_date', e.target.value)} />
                </Field>
                <Field label="End Date" dense>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.end_date || ''} onChange={e => setF('end_date', e.target.value)} />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Remarks" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.remarks || ''} onChange={e => setF('remarks', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- Performance -------- */}
      {formModalKey === 'performances' && (
        <Modal wide theme={theme} emoji="📈" title={editing ? 'Edit Evaluation' : 'Add Evaluation'}
          subtitle="One score per criterion — the weighted overall is computed server-side" onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submit}
            submitLabel={editing ? '💾 Update' : '➕ Add'} />}>
          <div className="space-y-2.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🗓️">Review Period</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Period" required hint="e.g. Mid-term 2082, Annual 2081/82">
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.period || ''} onChange={e => setF('period', e.target.value)} />
                </Field>
                <Field label="Academic Year" dense>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.academic_year || 0}
                    onChange={v => setF('academic_year', Number(v) || 0)}
                    options={[{ value: 0, label: '— None —' }, ...years.map(y => ({ value: y.id, label: y.name }))]} />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/70 to-violet-50/50 border border-indigo-100">
              <GroupLabel emoji="🎯">Criterion Scores</GroupLabel>
              {criteria.length === 0 ? (
                <NoticeBar tone="amber" emoji="⚙️">
                  No active performance criteria are configured. Add them in HR setup before scoring.
                </NoticeBar>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                  {criteria.map(c => (
                    <Field key={c.id} label={`${c.name}`} hint={`Weight ${c.weight}% · max ${c.max_score}`}>
                      <input type="number" min={0} max={c.max_score} step="0.01" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'}
                        value={(form.scores || {})[c.code] ?? ''}
                        onChange={e => setF('scores', { ...(form.scores || {}), [c.code]: e.target.value === '' ? 0 : Number(e.target.value) })} />
                    </Field>
                  ))}
                </div>
              )}
              {editing && form.overall_score !== undefined && (
                <div className="mt-3">
                  <NoticeBar tone="sky" emoji="🧮">
                    Current overall score (computed by the server): <b>{Number(form.overall_score || 0).toFixed(2)}</b> — it updates when you save new scores.
                  </NoticeBar>
                </div>
              )}
            </div>

            <div className={SOFT_CARD}>
              <GroupLabel emoji="📝">Feedback</GroupLabel>
              <div className="space-y-3 mt-3">
                <Field label="Next Evaluation Date" dense>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.next_evaluation_date || ''} onChange={e => setF('next_evaluation_date', e.target.value)} />
                </Field>
                <Field label="Recommendations" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.recommendations || ''} onChange={e => setF('recommendations', e.target.value)} placeholder="e.g. Promote, retain, needs improvement…" />
                </Field>
                <Field label="Remarks" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.remarks || ''} onChange={e => setF('remarks', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- Contract -------- */}
      {formModalKey === 'contracts' && (
        <Modal wide theme={theme} emoji="📜" title={editing ? 'Edit Contract' : 'Add Contract'}
          subtitle="Terms, salary and validity period" onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submit}
            submitLabel={editing ? '💾 Update' : '➕ Add'} />}>
          <div className="space-y-2.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="📜">Contract</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Contract Type" dense>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.contract_type || 0}
                    onChange={v => setF('contract_type', Number(v) || 0)}
                    options={[{ value: 0, label: '— Select type —' }, ...contractTypes.map(t => ({ value: t.id, label: t.name }))]} />
                </Field>
                <Field label="Contract Number" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.contract_number || ''} onChange={e => setF('contract_number', e.target.value)} placeholder="e.g. CTR-2082-0045" />
                </Field>
                <Field label="Start Date" required>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.start_date || ''} onChange={e => setF('start_date', e.target.value)} />
                </Field>
                <Field label="End Date" required>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.end_date || ''} onChange={e => setF('end_date', e.target.value)} />
                </Field>
                <Field label="Salary (Rs.)" hint="Hidden from users without payroll permission.">
                  <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.salary ?? 0} onChange={e => setF('salary', Number(e.target.value) || 0)} />
                </Field>
              </div>
              <div className="mt-3">
                <ToggleRow checked={!!form.is_renewed} onChange={v => setF('is_renewed', v)}
                  title="🔁 Renewed contract" sub="Tick when this contract supersedes a previous one" />
              </div>
              <div className="mt-3">
                <Field label="Terms & Conditions" dense>
                  <textarea rows={3} className={`${inp} resize-none`} value={form.terms || ''} onChange={e => setF('terms', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- Transfer (create only) -------- */}
      {formModalKey === 'transfers' && (
        <Modal wide theme={theme} emoji="🔄" title="Record Promotion / Transfer"
          subtitle="Appended to the permanent history — it can never be edited or deleted" onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submit} submitLabel="📌 Record Change" />}>
          <div className="space-y-2.5">
            <NoticeBar tone="sky" emoji="🔒">
              This writes a new history entry and updates the staff member's current position. Previous entries stay untouched.
            </NoticeBar>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🔄">Change Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Change Type" required>
                  <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.transfer_type || 'Promotion'} onChange={e => setF('transfer_type', e.target.value)}>
                    {TRANSFER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
                <Field label="Effective Date" required>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.effective_date || ''} onChange={e => setF('effective_date', e.target.value)} />
                </Field>
                <Field label="Previous Designation" dense>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.previous_designation || 0}
                    onChange={v => setF('previous_designation', Number(v) || 0)}
                    options={[{ value: 0, label: '— None —' }, ...designations.map(d => ({ value: d.id, label: d.name }))]} />
                </Field>
                <Field label="New Designation" dense>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.new_designation || 0}
                    onChange={v => setF('new_designation', Number(v) || 0)}
                    options={[{ value: 0, label: '— None —' }, ...designations.map(d => ({ value: d.id, label: d.name }))]} />
                </Field>
                <Field label="Previous Department" dense>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.previous_department || 0}
                    onChange={v => setF('previous_department', Number(v) || 0)}
                    options={[{ value: 0, label: '— None —' }, ...departments.map(d => ({ value: d.id, label: d.name }))]} />
                </Field>
                <Field label="New Department" dense>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.new_department || 0}
                    onChange={v => setF('new_department', Number(v) || 0)}
                    options={[{ value: 0, label: '— None —' }, ...departments.map(d => ({ value: d.id, label: d.name }))]} />
                </Field>
              </div>
              <div className="mt-3 space-y-3">
                <Field label="Reason" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.reason || ''} onChange={e => setF('reason', e.target.value)} placeholder="Why is this change happening?" />
                </Field>
                <Field label="Remarks" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.remarks || ''} onChange={e => setF('remarks', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- Asset assignment -------- */}
      {formModalKey === 'assets' && (
        <Modal theme={theme} emoji="🔑" title="Assign Asset"
          subtitle="Issue an item from the register to the selected staff member" onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submit}
            submitLabel="🔑 Assign" />}>
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 p-3 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100">
              <span className="w-7 h-7 rounded-xl bg-white flex items-center justify-center text-sm shadow-sm">👤</span>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold text-sky-500 uppercase tracking-wider">Issuing to</p>
                <p className="text-sm font-bold text-slate-700 truncate">
                  {selectedStaff ? (selectedStaff.full_name || `${selectedStaff.first_name} ${selectedStaff.last_name}`) : '—'}
                </p>
              </div>
            </div>
            <div className={SOFT_CARD}>
              <div className="space-y-3">
                <Field label="Asset" required>
                  <SearchableSelect className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.asset || 0} onChange={v => setF('asset', Number(v) || 0)}
                    options={[{ value: 0, label: '— Select asset —' },
                    ...assets.map(a => ({ value: a.id, label: `${a.name} (${a.asset_code})${a.is_assigned ? ' — already assigned' : ''}` }))]} />
                </Field>
                <Field label="Assigned Date" dense>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.assigned_date || ''} onChange={e => setF('assigned_date', e.target.value)} />
                </Field>
                <Field label="Condition on Assign" dense>
                  <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.condition_on_assign || 'Good'} onChange={e => setF('condition_on_assign', e.target.value)}>
                    {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </Field>
                <Field label="Expected Return Date" dense>
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.expected_return_date || ''} onChange={e => setF('expected_return_date', e.target.value)} />
                </Field>
                <Field label="Remarks" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.remarks || ''} onChange={e => setF('remarks', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- New asset -------- */}
      {modal === 'asset' && (
        <Modal theme={theme} emoji="📦" title="Add Asset" subtitle="Register a new item in the asset inventory"
          onClose={() => setModal(null)}
          footer={<ModalFooter theme={theme} saving={saving} onCancel={() => setModal(null)} onSubmit={submitAssetRecord} submitLabel="📦 Add Asset" />}>
          <div className="space-y-2.5">
            <div className={SOFT_CARD}>
              <div className="space-y-3">
                <Field label="Asset Name" required>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name || ''} onChange={e => setF('name', e.target.value)} placeholder="e.g. Dell Latitude 5440" />
                </Field>
                <Field label="Asset Code" required hint="Must be unique across the register.">
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.asset_code || ''} onChange={e => setF('asset_code', e.target.value)} placeholder="e.g. LAP-0012" />
                </Field>
                <Field label="Category" dense>
                  <input className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.category || ''} onChange={e => setF('category', e.target.value)} placeholder="e.g. Laptop, Mobile, ID Card, Keys" />
                </Field>
                <Field label="Description" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={form.description || ''} onChange={e => setF('description', e.target.value)} />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* -------- Return asset -------- */}
      {modal === 'return' && returnTarget && (
        <Modal theme={theme} emoji="↩️" title="Return Asset"
          subtitle={`${returnTarget.asset_name || 'Asset'} · ${returnTarget.asset_code || ''}`}
          onClose={() => { setModal(null); setReturnTarget(null); }}
          footer={<ModalFooter theme={theme} saving={saving}
            onCancel={() => { setModal(null); setReturnTarget(null); }}
            onSubmit={submitReturn} submitLabel="✅ Confirm Return" />}>
          <div className="space-y-2.5">
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-100">
              <p className="text-sm font-bold text-slate-700">📦 {returnTarget.asset_name}</p>
              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                {returnTarget.asset_code} · issued {dateOf(returnTarget.assigned_date)} to {returnTarget.employee_name || 'staff'}
              </p>
            </div>
            <div className={SOFT_CARD}>
              <div className="space-y-3">
                <Field label="Returned Date" hint="Leave blank to use today's date.">
                  <input type="date" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={returnForm.returned_date} onChange={e => setReturnForm(f => ({ ...f, returned_date: e.target.value }))} />
                </Field>
                <Field label="Condition on Return" dense>
                  <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={returnForm.condition_on_return} onChange={e => setReturnForm(f => ({ ...f, condition_on_return: e.target.value }))}>
                    {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </Field>
                <Field label="Remarks" dense>
                  <textarea rows={2} className={`${inp} resize-none`} value={returnForm.remarks} onChange={e => setReturnForm(f => ({ ...f, remarks: e.target.value }))} placeholder="Charger returned / minor scratch on lid…" />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDelete} name={deleteTarget?.name || ''} label={deleteTarget?.kind || 'record'}
        deleting={deleting} onConfirm={handleDelete} onCancel={() => { setShowDelete(false); setDeleteTarget(null); }} />
    </>
  );
}
