import { useCallback, useEffect, useState } from 'react';
import { libraryApi } from '../../api';
import type { LibraryLocation, LibraryRack, LibraryShelf } from '../../types';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import { Field, GroupLabel, ToggleRow } from '../../components/CuteUI';
import {
  ChalkAddButton, ChalkCard, ChalkEmpty, ChalkHeader, ChalkLoading, ChalkModal,
  ChalkModalFooter, ChalkPager, ChalkPill, ChalkSearch, ChalkStat, ChalkTitle,
  chalkBtn, chalkInp as inp,
} from '../../components/ChalkUI';

type ModalType = 'location' | 'rack' | 'shelf';

const MODAL_META: Record<ModalType, { emoji: string; label: string; desc: string }> = {
  location: { emoji: '🏢', label: 'Location', desc: 'Buildings, floors and wings' },
  rack: { emoji: '🗄️', label: 'Rack', desc: 'Racks inside a location' },
  shelf: { emoji: '📗', label: 'Shelf', desc: 'Shelves inside a rack' },
};

/** The tiny pencil the tree rows use, since a full RowActions is too heavy here. */
const PENCIL =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-violet-200 bg-white/80 text-violet-500 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 active:translate-y-0 active:scale-95';
const BIN =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-rose-200 bg-rose-50/70 text-rose-400 transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-50 active:translate-y-0 active:scale-95';

export default function LibraryLocationsPage() {
  const [locations, setLocations] = useState<LibraryLocation[]>([]);
  const [racks, setRacks] = useState<LibraryRack[]>([]);
  const [shelves, setShelves] = useState<LibraryShelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedLocation, setExpandedLocation] = useState<number | null>(null);
  const [expandedRack, setExpandedRack] = useState<number | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<ModalType>('location');
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string; type: string } | null>(null);
  const [search, setSearch] = useState('');
  const [locPage, setLocPage] = useState(1);
  const [locTotal, setLocTotal] = useState(0);
  const locPageSize = 10;

  const fetchAll = useCallback(async (pageNum: number = 1) => {
    setLoading(true);
    Promise.allSettled([
      libraryApi.locations.list({ page: pageNum, page_size: locPageSize }),
      libraryApi.racks.list({ page_size: 500 }),
      libraryApi.shelves.list({ page_size: 1000 }),
    ]).then(([locRes, rackRes, shelfRes]) => {
      if (locRes.status === 'fulfilled') {
        setLocations(locRes.value.data.results || []);
        setLocTotal(locRes.value.data.count || 0);
        setLocPage(pageNum);
      }
      if (rackRes.status === 'fulfilled') setRacks(rackRes.value.data.results || []);
      if (shelfRes.status === 'fulfilled') setShelves(shelfRes.value.data.results || []);
      const failed = [locRes, rackRes, shelfRes].filter(r => r.status === 'rejected');
      if (failed.length > 0) toast.error('Failed to load some library data');
    }).catch(() => {
      toast.error('Failed to load locations');
    }).finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchAll(1); }, [fetchAll]);

  const getRacksForLocation = (locId: number) => racks.filter(r => r.location === locId);
  const getShelvesForRack = (rackId: number) => shelves.filter(s => s.rack === rackId);

  const openLocationModal = (item?: LibraryLocation) => {
    setModalType('location');
    setEditing(item || null);
    setForm(item ? {
      name: item.name, code: item.code, building: item.building || '',
      floor: item.floor || '', description: item.description || '', is_active: item.is_active,
    } : { name: '', code: '', building: '', floor: '', description: '', is_active: true });
    setShowModal(true);
  };

  const openRackModal = (locationId: number, item?: LibraryRack) => {
    setModalType('rack');
    setEditing(item || null);
    setForm(item ? {
      location: item.location, code: item.code, label: item.label || '',
      description: item.description || '', is_active: item.is_active,
    } : { location: locationId, code: '', label: '', description: '', is_active: true });
    setShowModal(true);
  };

  const openShelfModal = (rackId: number, item?: LibraryShelf) => {
    setModalType('shelf');
    setEditing(item || null);
    setForm(item ? {
      rack: item.rack, code: item.code, label: item.label || '',
      capacity: item.capacity || 0, is_active: item.is_active,
    } : { rack: rackId, code: '', label: '', capacity: 0, is_active: true });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (modalType === 'location' && !form.name?.trim()) { toast.error('Location name is required'); return; }
    if (modalType === 'rack' && !form.code?.trim()) { toast.error('Rack code is required'); return; }
    if (modalType === 'shelf' && !form.code?.trim()) { toast.error('Shelf code is required'); return; }

    setSaving(true);
    try {
      if (modalType === 'location') {
        if (editing) await libraryApi.locations.update(editing.id, form);
        else await libraryApi.locations.create(form);
        toast.success(`Location ${editing ? 'updated' : 'created'}`);
      } else if (modalType === 'rack') {
        if (editing) await libraryApi.racks.update(editing.id, form);
        else await libraryApi.racks.create(form);
        toast.success(`Rack ${editing ? 'updated' : 'created'}`);
      } else {
        if (editing) await libraryApi.shelves.update(editing.id, form);
        else await libraryApi.shelves.create(form);
        toast.success(`Shelf ${editing ? 'updated' : 'created'}`);
      }
      setShowModal(false);
      fetchAll(locPage);
    } catch (err: any) {
      const msg = err?.response?.data ? Object.values(err.response.data).flat().join(', ') : 'Failed to save';
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.type === 'location') await libraryApi.locations.delete(confirmDelete.id);
      else if (confirmDelete.type === 'rack') await libraryApi.racks.delete(confirmDelete.id);
      else await libraryApi.shelves.delete(confirmDelete.id);
      toast.success(`${confirmDelete.type.charAt(0).toUpperCase() + confirmDelete.type.slice(1)} deleted`);
      fetchAll(locPage);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete');
    }
    setConfirmDelete(null);
  };

  const toggleLocation = (locId: number) => {
    setExpandedLocation(expandedLocation === locId ? null : locId);
    setExpandedRack(null);
  };

  const toggleRack = (rackId: number) => {
    setExpandedRack(expandedRack === rackId ? null : rackId);
  };

  const filteredLocations = locations.filter(loc => {
    if (!search) return true;
    const q = search.toLowerCase();
    return loc.name.toLowerCase().includes(q) ||
      (loc.code || '').toLowerCase().includes(q) ||
      (loc.building || '').toLowerCase().includes(q);
  });

  const totalRacks = racks.length;
  const totalShelves = shelves.length;
  const totalCapacity = shelves.reduce((s, sh) => s + (sh.capacity || 0), 0);

  const meta = MODAL_META[modalType];

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="🗺️" title="Library Locations"
        subtitle="Locations, racks and shelves — the whole map"
        badge={{ emoji: '🏢', value: loading ? '—' : locations.length, label: 'Locations' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ChalkStat dense emoji="🏢" label="Locations" value={loading ? '—' : locations.length} tint="bg-sky-400" hint="buildings & wings" />
        <ChalkStat dense emoji="🗄️" label="Racks" value={loading ? '—' : totalRacks} tint="bg-indigo-400" hint="inside locations" />
        <ChalkStat dense emoji="📗" label="Shelves" value={loading ? '—' : totalShelves} tint="bg-violet-400" hint="inside racks" />
        <ChalkStat dense emoji="📦" label="Book Capacity" value={loading ? '—' : totalCapacity} tint="bg-emerald-400" hint="books it can hold" />
      </div>

      {/* --------------------- filters --------------------- */}
      <ChalkCard>
        <ChalkSearch value={search} onChange={setSearch} placeholder="Search by name, code or building…" />
      </ChalkCard>

      {/* --------------------- the tree --------------------- */}
      <ChalkCard>
        <ChalkTitle emoji="🗺️" title="Location Map" sub={`${locTotal} ${locTotal === 1 ? 'location' : 'locations'} on file`}
          right={<ChalkAddButton onClick={() => openLocationModal()} label="Add Location" />} />

        <div className="mt-3">
          {loading ? (
            <ChalkLoading label="Loading locations…" sub="Unfolding racks and shelves" />
          ) : filteredLocations.length === 0 ? (
            search.trim() ? (
              <ChalkEmpty emoji="🔍" title="No locations found"
                hint="Try a different name, code or building."
                actionLabel="Clear search" onAction={() => setSearch('')} />
            ) : (
              <ChalkEmpty emoji="🗺️" title="No locations yet"
                hint="Add your first location to get started."
                actionLabel="Add Location" onAction={() => openLocationModal()} />
            )
          ) : (
            <div className="space-y-2.5">
              {filteredLocations.map(loc => {
                const locRacks = getRacksForLocation(loc.id);
                const isExpanded = expandedLocation === loc.id;

                return (
                  <div key={loc.id}
                    className={`overflow-hidden rounded-[1.5rem] border border-dashed transition-all duration-200 ${
                      isExpanded ? 'border-violet-300 bg-violet-50/40' : 'border-violet-200 bg-white/70'}`}>
                    <div className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-3.5 transition-colors hover:bg-violet-50/40"
                      onClick={() => toggleLocation(loc.id)}>
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/90 text-xl shadow-sm transition-all duration-200 ${
                          isExpanded
                            ? 'bg-gradient-to-br from-violet-100 to-rose-100'
                            : 'bg-gradient-to-br from-sky-100 to-cyan-100'}`}>
                          🏢
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate font-heading text-sm font-extrabold text-slate-700">{loc.name}</h3>
                            {loc.code && <ChalkPill tone="sky">{loc.code}</ChalkPill>}
                            {!loc.is_active && <ChalkPill tone="slate" emoji="⭕">Inactive</ChalkPill>}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            {loc.building && <span>🏗️ {loc.building}</span>}
                            {loc.floor && <span>🪜 Floor {loc.floor}</span>}
                            <span>🗄️ {locRacks.length} rack{locRacks.length === 1 ? '' : 's'}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5" onClick={e => e.stopPropagation()}>
                        <button onClick={() => openRackModal(loc.id)} className={chalkBtn}>＋ Rack</button>
                        <button onClick={() => openLocationModal(loc)} title="Edit" aria-label={`Edit ${loc.name}`} className={PENCIL}>
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125" /></svg>
                        </button>
                        <button onClick={() => setConfirmDelete({ id: loc.id, name: loc.name, type: 'location' })} title="Delete" aria-label={`Delete ${loc.name}`} className={BIN}>
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" /></svg>
                        </button>
                        <span className={`text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}>›</span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2.5 border-t border-dashed border-violet-200 px-3.5 pb-3.5 pt-3">
                        {locRacks.length === 0 ? (
                          <div className="py-6 text-center">
                            <p className="text-xs text-slate-400">🗄️ No racks in this location yet</p>
                            <button onClick={() => openRackModal(loc.id)} className={`${chalkBtn} mt-2`}>＋ Add the first rack</button>
                          </div>
                        ) : locRacks.map(rack => {
                          const rackShelves = getShelvesForRack(rack.id);
                          const isRackExpanded = expandedRack === rack.id;

                          return (
                            <div key={rack.id}
                              className={`overflow-hidden rounded-[1.25rem] border border-dashed transition-all duration-200 ${
                                isRackExpanded ? 'border-sky-300 bg-sky-50/50' : 'border-violet-100 bg-white/70'}`}>
                              <div className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-2.5 transition-colors hover:bg-sky-50/50"
                                onClick={() => toggleRack(rack.id)}>
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/90 text-sm shadow-sm transition-all duration-200 ${
                                    isRackExpanded ? 'bg-gradient-to-br from-sky-100 to-cyan-100' : 'bg-violet-50/70'}`}>
                                    🗄️
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs font-extrabold text-slate-700">{rack.code}</span>
                                      {rack.label && <span className="truncate text-[11px] text-slate-400">· {rack.label}</span>}
                                      {!rack.is_active && <ChalkPill tone="slate" emoji="⭕">Inactive</ChalkPill>}
                                    </div>
                                    <span className="text-[11px] text-slate-400">📗 {rackShelves.length} shelf{rackShelves.length === 1 ? '' : 'ves'}</span>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5" onClick={e => e.stopPropagation()}>
                                  <button onClick={() => openShelfModal(rack.id)} className={chalkBtn}>＋ Shelf</button>
                                  <button onClick={() => openRackModal(loc.id, rack)} title="Edit" aria-label={`Edit ${rack.code}`} className={PENCIL}>
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125" /></svg>
                                  </button>
                                  <button onClick={() => setConfirmDelete({ id: rack.id, name: rack.code, type: 'rack' })} title="Delete" aria-label={`Delete ${rack.code}`} className={BIN}>
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" /></svg>
                                  </button>
                                  <span className={`text-slate-400 transition-transform duration-200 ${isRackExpanded ? 'rotate-90' : ''}`}>›</span>
                                </div>
                              </div>

                              {isRackExpanded && (
                                <div className="border-t border-dashed border-sky-200 px-2.5 pb-2.5 pt-2.5">
                                  {rackShelves.length === 0 ? (
                                    <div className="py-4 text-center">
                                      <p className="text-xs text-slate-400">📗 No shelves in this rack</p>
                                      <button onClick={() => openShelfModal(rack.id)} className={`${chalkBtn} mt-2`}>＋ Add the first shelf</button>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                      {rackShelves.map(shelf => (
                                        <div key={shelf.id}
                                          className="flex items-center justify-between gap-2 rounded-[1.1rem] border border-dashed border-emerald-200 bg-emerald-50/40 px-2.5 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-50">
                                          <div className="flex min-w-0 items-center gap-2">
                                            <span className="shrink-0 text-sm">📗</span>
                                            <div className="min-w-0">
                                              <span className="text-xs font-extrabold text-slate-700">{shelf.code}</span>
                                              {shelf.label && <span className="ml-1 truncate text-[11px] text-slate-400">{shelf.label}</span>}
                                              {shelf.capacity > 0 && (
                                                <span className="ml-1 text-[10px] text-slate-400">· cap {shelf.capacity}</span>
                                              )}
                                            </div>
                                          </div>
                                          <div className="flex shrink-0 items-center gap-1.5">
                                            <button onClick={() => openShelfModal(rack.id, shelf)} title="Edit" aria-label={`Edit ${shelf.code}`} className={PENCIL}>
                                              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125" /></svg>
                                            </button>
                                            <button onClick={() => setConfirmDelete({ id: shelf.id, name: shelf.code, type: 'shelf' })} title="Delete" aria-label={`Delete ${shelf.code}`} className={BIN}>
                                              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" /></svg>
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ChalkCard>

      {/* --------------------- pagination --------------------- */}
      <ChalkPager page={locPage} pageSize={locPageSize} total={locTotal} onPage={p => fetchAll(p)} unit="locations" />

      {/* --------------------- create / edit --------------------- */}
      {showModal && (
        <ChalkModal wide={modalType === 'location'} emoji={editing ? '✏️' : meta.emoji}
          title={`${editing ? 'Edit' : 'Add'} ${meta.label}`}
          subtitle={meta.desc}
          onClose={() => setShowModal(false)}
          footer={<ChalkModalFooter onCancel={() => setShowModal(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editing ? '💾 Save Changes' : '✨ Create'} />}>
          <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
            {modalType === 'location' && (
              <>
                <GroupLabel emoji="🏢">Location Details</GroupLabel>
                <div className="mt-3 space-y-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Location Name" required>
                      <input type="text" value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} className={inp} placeholder="e.g. Main Library" />
                    </Field>
                    <Field label="Code" hint="Short identifier shown on cards">
                      <input type="text" value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value })} className={inp} placeholder="e.g. ML-01" />
                    </Field>
                    <Field label="Building">
                      <input type="text" value={form.building || ''} onChange={e => setForm({ ...form, building: e.target.value })} className={inp} placeholder="e.g. Block A" />
                    </Field>
                    <Field label="Floor">
                      <input type="text" value={form.floor || ''} onChange={e => setForm({ ...form, floor: e.target.value })} className={inp} placeholder="e.g. Ground Floor" />
                    </Field>
                  </div>
                  <Field label="Description">
                    <textarea value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })} rows={2} className={`${inp} resize-none`} placeholder="Optional description" />
                  </Field>
                  <ToggleRow checked={form.is_active ?? true} onChange={v => setForm({ ...form, is_active: v })} title="Active" sub="Inactive locations are hidden from pickers" />
                </div>
              </>
            )}

            {modalType === 'rack' && (
              <>
                <GroupLabel emoji="🗄️">Rack Details</GroupLabel>
                <div className="mt-3 space-y-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Rack Code" required>
                      <input type="text" value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value })} className={inp} placeholder="e.g. R-01" />
                    </Field>
                    <Field label="Label">
                      <input type="text" value={form.label || ''} onChange={e => setForm({ ...form, label: e.target.value })} className={inp} placeholder="e.g. Fiction Rack" />
                    </Field>
                  </div>
                  <Field label="Description">
                    <textarea value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })} rows={2} className={`${inp} resize-none`} placeholder="Optional description" />
                  </Field>
                  <ToggleRow checked={form.is_active ?? true} onChange={v => setForm({ ...form, is_active: v })} title="Active" sub="Inactive racks are hidden from pickers" />
                </div>
              </>
            )}

            {modalType === 'shelf' && (
              <>
                <GroupLabel emoji="📗">Shelf Details</GroupLabel>
                <div className="mt-3 space-y-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Shelf Code" required>
                      <input type="text" value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value })} className={inp} placeholder="e.g. S-01" />
                    </Field>
                    <Field label="Label">
                      <input type="text" value={form.label || ''} onChange={e => setForm({ ...form, label: e.target.value })} className={inp} placeholder="e.g. Top Shelf" />
                    </Field>
                    <Field label="Capacity" hint="How many books fit here">
                      <input type="number" value={form.capacity || 0} min={0} onChange={e => setForm({ ...form, capacity: Number(e.target.value) })} className={inp} placeholder="0" />
                    </Field>
                  </div>
                  <ToggleRow checked={form.is_active ?? true} onChange={v => setForm({ ...form, is_active: v })} title="Active" sub="Inactive shelves are hidden from pickers" />
                </div>
              </>
            )}
          </div>
        </ChalkModal>
      )}

      <DeleteConfirmModal
        open={!!confirmDelete}
        name={confirmDelete?.name || ''}
        label={confirmDelete?.type || 'item'}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
