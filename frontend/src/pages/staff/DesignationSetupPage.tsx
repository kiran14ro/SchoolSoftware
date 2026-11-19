import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { Designation, Department, StaffType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): any[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

const emptyForm = (): Partial<Designation> => ({
  name: '', code: '', department: undefined, staff_type: null, grade: '',
  description: '', is_active: true,
});

export default function DesignationSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<Designation[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staffTypes, setStaffTypes] = useState<StaffType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Designation>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Designation | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      hrApi.designations.list({ page_size: 500 }),
      hrApi.departments.list({ page_size: 500 }),
      hrApi.staffTypes.list({ page_size: 500 }),
    ])
      .then(([des, dep, st]) => {
        setItems(toRows(des) as Designation[]);
        setDepartments(toRows(dep) as Department[]);
        setStaffTypes(toRows(st) as StaffType[]);
      })
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load designations'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      [i.name, i.code, i.grade, i.department_name, i.description]
        .filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

  const typeName = (id?: number | null) =>
    staffTypes.find(t => t.id === Number(id))?.name;

  const openModal = (item?: Designation) => {
    setEditing(item?.id ?? null);
    setForm(item ? {
      name: item.name || '', code: item.code || '',
      department: item.department ?? undefined,
      staff_type: item.staff_type ?? null,
      grade: item.grade || '', description: item.description || '',
      is_active: !!item.is_active,
    } : emptyForm());
    setModal(true);
  };

  const submit = async () => {
    if (!form.name?.trim()) { toast.error('Name is required'); return; }
    if (!form.department) { toast.error('Department is required'); return; }
    if (saving) return;
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      code: (form.code || '').trim().toUpperCase(),
      department: Number(form.department),
      staff_type: form.staff_type ? Number(form.staff_type) : null,
      grade: form.grade || '',
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.designations.update(editing, payload as Partial<Designation>);
      else await hrApi.designations.create(payload as Partial<Designation>);
      toast.success(editing ? 'Designation updated' : 'Designation created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save designation');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.designations.delete(deleteTarget.id);
      toast.success('Designation deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏷️" title="Designations"
        subtitle="Job titles staff are appointed to 🧑‍💼"
        badge={{ emoji: '🏷️', value: items.length, label: 'Designations' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="🏷️" title="Designations"
          sub={`${items.length} designation${items.length === 1 ? '' : 's'} configured`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search designations…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Designation" />
        </div>
      </div>

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading designations…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '🏷️'}
            title={items.length ? 'No matching designations' : 'No designations yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Add job titles such as Head Teacher, Assistant Teacher, Accountant…'}
            actionLabel={items.length ? undefined : 'Add Designation'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense>Department</Th>
                  <Th dense>Staff type</Th>
                  <Th dense>Grade</Th>
                  <Th dense align="right">Staff</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((d, idx) => {
                  const st = typeName(d.staff_type);
                  return (
                    <Tr key={d.id} theme={THEMES.sky}>
                      <td className="px-2.5 py-1.5">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${d.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🏷️</span>
                          <span className="font-bold text-slate-700 truncate">{d.name}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5"><Badge tone="indigo">{d.code || '—'}</Badge></td>
                      <td className="px-2.5 py-1.5 text-xs text-slate-600 truncate">{d.department_name || '—'}</td>
                      <td className="px-2.5 py-1.5">
                        {st ? <Badge tone="sky">{st}</Badge> : <span className="text-xs text-slate-300">—</span>}
                      </td>
                      <td className="px-2.5 py-1.5 text-xs text-slate-600">{d.grade || '—'}</td>
                      <td className="px-2.5 py-1.5 text-right">
                        <span className="font-mono text-xs font-bold text-slate-600">{d.employee_count ?? 0}</span>
                      </td>
                      <td className="px-2.5 py-1.5"><StatusPill active={!!d.is_active} /></td>
                      <td className="px-2.5 py-1.5">
                        <RowActions onEdit={() => openModal(d)} onDelete={() => setDeleteTarget(d)} />
                      </td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '🏷️'}
          title={editing ? 'Edit Designation' : 'Add Designation'}
          subtitle="Job titles and where they belong"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Designation' : '✅ Create Designation'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Head Teacher" />
              </Field>
              <Field label="Code" hint="Short unique code, e.g. HT">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="HT" />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Department" required hint="Set up departments first">
                <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.department ?? ''}
                  onChange={e => setForm(f => ({ ...f, department: e.target.value ? Number(e.target.value) : undefined }))}>
                  <option value="">-- Select department --</option>
                  {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </Field>
              <Field label="Staff type" hint="Optional — restrict to one category">
                <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.staff_type ?? ''}
                  onChange={e => setForm(f => ({ ...f, staff_type: e.target.value ? Number(e.target.value) : null }))}>
                  <option value="">-- Any --</option>
                  {staffTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Grade" hint="e.g. A, B, Senior, Junior">
              <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.grade ?? ''}
                onChange={e => setForm(f => ({ ...f, grade: e.target.value }))}
                placeholder="A" />
            </Field>
            <Field label="Description" dense>
              <textarea rows={2} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Scope of responsibility…" />
            </Field>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive designations are hidden when creating staff" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Designation" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
