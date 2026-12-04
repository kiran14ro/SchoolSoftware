import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { Publisher, PaginatedResponse } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import { Field, GroupLabel, RowActions } from '../../components/CuteUI';
import { autoNepali } from '../../utils/nepaliTranslit';
import {
  CHALK_CYCLE, ChalkAddButton, ChalkChips, ChalkCard, ChalkEmpty, ChalkFab,
  ChalkHeader, ChalkLoading, ChalkModal, ChalkModalFooter, ChalkMonogram,
  ChalkPager, ChalkPill, ChalkSearch, ChalkStat, ChalkTable, ChalkTitle,
  chalkInp as inp, chalkRow, chalkTd, chalkTh,
} from '../../components/ChalkUI';

const EMPTY_FORM = { name: '', nepali_name: '', address: '', phone: '', email: '', website: '', contact_person: '', notes: '' };

const SOFT_CARD = 'rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4';

export default function LibraryPublishersPage() {
  const [data, setData] = useState<PaginatedResponse<Publisher> | null>(null);
  const [booksCount, setBooksCount] = useState<Record<number, number>>({});
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [showForm, setShowForm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editId, setEditId] = useState(0);
  const [form, setForm] = useState<Record<string, any>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteId, setDeleteId] = useState(0);
  const [deleteName, setDeleteName] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { page: params.page || 1, page_size: pageSize };
    if (params.search) p.search = params.search;
    if (params.is_active !== undefined && params.is_active !== '') p.is_active = params.is_active;
    libraryApi.publishers.list(p)
      .then(res => {
        setData(res.data);
        res.data.results.forEach(pub => {
          libraryApi.books.list({ publisher: pub.id }).then(r => {
            setBooksCount(prev => ({ ...prev, [pub.id]: r.data.count || 0 }));
          }).catch(() => {});
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => {
      load({ search, is_active: filterStatus, page: 1 });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, filterStatus]);

  const setField = (key: string, val: any) => {
    setForm(f => {
      const next = { ...f, [key]: val };
      if (key === 'name') next.nepali_name = autoNepali(f.name || '', val || '', f.nepali_name || '');
      return next;
    });
    setErrors(e => ({ ...e, [key]: '' }));
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Name is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setEditMode(false); setEditId(0); setErrors({}); setShowForm(true);
  };

  const openEdit = (p: Publisher) => {
    setForm({ name: p.name || '', nepali_name: p.nepali_name || '', address: p.address || '', phone: p.phone || '', email: p.email || '', website: p.website || '', contact_person: p.contact_person || '', notes: p.notes || '' });
    setEditMode(true); setEditId(p.id); setErrors({}); setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = { ...form };
      if (editMode) await libraryApi.publishers.update(editId, payload);
      else await libraryApi.publishers.create(payload);
      toast.success(editMode ? 'Publisher updated' : 'Publisher created');
      setShowForm(false);
      load({ search, is_active: filterStatus, page });
    } catch (err: any) {
      if (err.response?.data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(err.response.data).forEach(([k, v]: any) => { apiErrors[k] = Array.isArray(v) ? v[0] : v; });
        setErrors(apiErrors);
      } else { toast.error('Failed to save publisher'); }
    } finally { setSaving(false); }
  };

  const openDelete = (id: number, name: string) => { setDeleteId(id); setDeleteName(name); setShowDeleteConfirm(true); };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await libraryApi.publishers.delete(deleteId);
      toast.success('Publisher deleted');
      setShowDeleteConfirm(false);
      load({ search, is_active: filterStatus, page });
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete publisher');
    } finally { setDeleting(false); }
  };

  const inputField = (label: string, key: string, type = 'text', required = false) => (
    <div>
      <Field label={label} required={required}>
        <input type={type} className={`${inp} ${errors[key] ? 'border-rose-300 bg-rose-50' : ''}`}
          value={form[key] || ''} onChange={e => setField(key, e.target.value)} />
      </Field>
      {errors[key] && <p className="mt-1 text-[10px] font-semibold text-rose-500">⚠️ {errors[key]}</p>}
    </div>
  );

  const totalPublishers = data?.count || 0;
  const activePublishers = data?.results?.filter(p => p.is_active).length || 0;
  const inactivePublishers = totalPublishers - activePublishers;
  const booksPublished = Object.values(booksCount).reduce((a, b) => a + b, 0);

  const goToPage = (p: number) => {
    setPage(p);
    load({ search, is_active: filterStatus, page: p });
  };

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="🏢" title="Publishers"
        subtitle="The presses behind every page — partners and contacts 💙"
        badge={{ emoji: '🏢', value: loading ? '—' : totalPublishers, label: 'Publishers' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ChalkStat dense emoji="🏢" label="Total Publishers" value={loading ? '—' : totalPublishers} tint="bg-sky-400" hint="on record" />
        <ChalkStat dense emoji="💚" label="Active" value={loading ? '—' : activePublishers} tint="bg-emerald-400" hint="still sourcing" />
        <ChalkStat dense emoji="⭕" label="Inactive" value={loading ? '—' : inactivePublishers} tint="bg-amber-400" hint="kept for history" />
        <ChalkStat dense emoji="📚" label="Books Published" value={loading ? '—' : booksPublished} tint="bg-violet-400" hint="across these presses" />
        <ChalkStat dense emoji="👀" label="On this page" value={loading ? '—' : data?.results.length || 0} tint="bg-indigo-400" hint="in the table" />
      </div>

      {/* --------------------- filters --------------------- */}
      <ChalkCard>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[200px] flex-1">
            <ChalkSearch value={search} onChange={setSearch} placeholder="Search publishers by name…" />
          </div>
          <ChalkChips value={filterStatus} onChange={setFilterStatus}
            items={[{ key: '', label: '🌈 All', count: totalPublishers },
              { key: 'true', label: '💚 Active', count: activePublishers },
              { key: 'false', label: '⭕ Inactive', count: inactivePublishers }]} />
          <button onClick={() => { setSearch(''); setFilterStatus(''); }}
            className="rounded-full border border-dashed border-slate-200 bg-white/80 px-3.5 py-1.5 text-[11px] font-extrabold text-slate-500 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 active:translate-y-0 active:scale-95">
            🧹 Clear
          </button>
        </div>
      </ChalkCard>

      {/* --------------------- publisher list --------------------- */}
      <ChalkCard>
        <ChalkTitle emoji="🏢" title="Publisher Directory"
          sub={`Showing ${data?.results.length || 0} of ${totalPublishers} publishers`}
          right={<ChalkAddButton onClick={openCreate} label="Add Publisher" />} />

        <div className="mt-3">
          {loading ? (
            <ChalkLoading label="Finding publishers…" sub="Checking every press on file" />
          ) : !data?.results.length ? (
            search.trim() || filterStatus ? (
              <ChalkEmpty emoji="🔍" title="No matching publishers"
                hint="No publishers match the current filters — try a different search or status."
                actionLabel="Clear filters"
                onAction={() => { setSearch(''); setFilterStatus(''); }} />
            ) : (
              <ChalkEmpty emoji="🏢" title="No publishers yet"
                hint="Add your first publisher to keep book sourcing tidy!"
                actionLabel="Add Publisher" onAction={openCreate} />
            )
          ) : (
            <ChalkTable>
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Publishers</caption>
                <thead className="bg-[#f3f0fe]">
                  <tr>
                    <th className={`${chalkTh} w-12`}>S.N.</th>
                    <th className={chalkTh}>Name</th>
                    <th className={chalkTh}>Contact Person</th>
                    <th className={`${chalkTh} hidden lg:table-cell`}>Phone</th>
                    <th className={`${chalkTh} hidden xl:table-cell`}>Email</th>
                    <th className={chalkTh}>Books</th>
                    <th className={chalkTh}>Status</th>
                    <th className={`${chalkTh} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((p, idx) => (
                    <tr key={p.id} className={chalkRow}>
                      <td className={`${chalkTd} text-slate-400`}>{(page - 1) * pageSize + idx + 1}</td>
                      <td className={chalkTd}>
                        <div className="flex items-center gap-3">
                          <ChalkMonogram name={p.name} tone={CHALK_CYCLE[idx % CHALK_CYCLE.length]} />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-700">{p.name}</p>
                            {p.nepali_name && <p className="truncate text-[11px] text-slate-400">{p.nepali_name}</p>}
                          </div>
                        </div>
                      </td>
                      <td className={`${chalkTd} text-slate-500`}>{p.contact_person || '—'}</td>
                      <td className={`${chalkTd} hidden font-mono text-slate-500 lg:table-cell`}>{p.phone || '—'}</td>
                      <td className={`${chalkTd} hidden max-w-[180px] truncate text-slate-500 xl:table-cell`}>{p.email || '—'}</td>
                      <td className={chalkTd}>
                        <ChalkPill tone="sky" emoji="📚">{booksCount[p.id] ?? 0}</ChalkPill>
                      </td>
                      <td className={chalkTd}>
                        <ChalkPill tone={p.is_active ? 'emerald' : 'slate'} emoji={p.is_active ? '💚' : '⭕'}>
                          {p.is_active ? 'Active' : 'Inactive'}
                        </ChalkPill>
                      </td>
                      <td className={`${chalkTd} text-right`}>
                        <RowActions onEdit={() => openEdit(p)} onDelete={() => openDelete(p.id, p.name)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ChalkTable>
          )}
        </div>
      </ChalkCard>

      {/* --------------------- pagination --------------------- */}
      <ChalkPager page={page} pageSize={pageSize} total={totalPublishers} onPage={goToPage} unit="publishers" />

      {/* --------------------- create / edit --------------------- */}
      {showForm && (
        <ChalkModal wide emoji={editMode ? '✏️' : '✨'}
          title={editMode ? 'Edit Publisher' : 'Add New Publisher'}
          subtitle="Fill in the publisher details below"
          onClose={() => setShowForm(false)}
          footer={<ChalkModalFooter onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editMode ? '✅ Update Publisher' : '✅ Create Publisher'} />}>
          <div className={SOFT_CARD}>
            <GroupLabel emoji="🏢">Publisher Information</GroupLabel>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {inputField('Name', 'name', 'text', true)}
              {inputField('Nepali Name', 'nepali_name')}
              {inputField('Contact Person', 'contact_person')}
              {inputField('Phone', 'phone', 'tel')}
              {inputField('Email', 'email', 'email')}
              {inputField('Website', 'website', 'url')}
            </div>
            <div className="mt-3">
              {inputField('Address', 'address')}
            </div>
            <div className="mt-3">
              <Field label="Notes">
                <textarea className={`${inp} resize-none`} rows={2} value={form.notes || ''}
                  onChange={e => setField('notes', e.target.value)} placeholder="Additional notes" />
              </Field>
            </div>
          </div>
        </ChalkModal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteName} label="Publisher" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />

      <ChalkFab onClick={openCreate} label="Add Publisher" />
    </div>
  );
}
