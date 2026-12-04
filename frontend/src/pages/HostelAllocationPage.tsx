import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hostelApi, students as studentsApi, academicYears } from '../api';
import type {
  AcademicYear, HostelAllocation, HostelBuilding, HostelBed, HostelOccupancy,
  HostelRoom, Student,
} from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  Badge, LoadingState, EmptyState, StatusPill, RowActions, Modal, ModalFooter,
  AddButton, SearchInput, themeInputCls, NoticeBar,
} from '../components/CuteUI';
import { pickSessionWithData } from '../utils/sessionFallback';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

interface Form {
  student: number;
  building: number;
  room: number;
  bed: number;
  start_date: string;
  end_date: string;
  deposit_amount: string;
  is_active: boolean;
  remarks: string;
}

const EMPTY_FORM: Form = {
  student: 0, building: 0, room: 0, bed: 0,
  start_date: '', end_date: '', deposit_amount: '',
  is_active: true, remarks: '',
};

export default function HostelAllocationPage() {
  const { currentYear } = useActiveAcademicYear();
  const [rows, setRows] = useState<HostelAllocation[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [autoPicked, setAutoPicked] = useState(false);
  const [yearNotice, setYearNotice] = useState('');
  const [buildings, setBuildings] = useState<HostelBuilding[]>([]);
  const [allRooms, setAllRooms] = useState<HostelRoom[]>([]);
  const [occupancy, setOccupancy] = useState<HostelOccupancy | null>(null);
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    academicYears.list().then(r => setYears(r.data.results || [])).catch(() => setYears([]));
    hostelApi.buildings.list({ is_active: true }).then(r => setBuildings(r.data.results || [])).catch(() => setBuildings([]));
    hostelApi.rooms.list({ is_active: true }).then(r => setAllRooms(r.data.results || [])).catch(() => setAllRooms([]));
  }, []);

  // Beds are allotted per session. Open the session that actually holds
  // residents when the globally current one is empty, and say why.
  useEffect(() => {
    if (autoPicked || !years.length || !currentYear) return;
    setAutoPicked(true);
    pickSessionWithData(years, currentYear, async y =>
      (await hostelApi.allocations.list({ academic_year: y, page_size: 1 })).data.count || 0,
    'hostel bed allocations').then(pick => {
      if (pick) {
        setSelectedYear(pick.yearId);
        setYearNotice(pick.notice);
      } else {
        setSelectedYear(currentYear.id);
      }
    }).catch(() => setSelectedYear(currentYear.id));
  }, [autoPicked, years, currentYear]);

  const load = useCallback(async (year: number) => {
    setLoading(true);
    try {
      const [allocRes, occRes] = await Promise.all([
        hostelApi.allocations.list({ academic_year: year, page_size: 500 }),
        hostelApi.occupancy(year).catch(() => null),
      ]);
      setRows(allocRes.data.results || []);
      setOccupancy(occRes?.data ?? null);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedYear) load(selectedYear);
  }, [selectedYear, load]);

  useEffect(() => {
    if (!selectedYear) return;
    studentsApi.list({ academic_year: selectedYear, page_size: 500, is_active: true })
      .then((r: any) => setStudentList(r.data.results || []))
      .catch(() => setStudentList([]));
  }, [selectedYear]);

  const roomsForBuilding = useMemo(
    () => allRooms.filter(r => r.building === form.building).sort((a, b) => a.room_no.localeCompare(b.room_no)),
    [allRooms, form.building]);

  /**
   * Beds in the chosen room, with who is in each.
   *
   * Read from the occupancy report rather than the bed list, because that report
   * counts active allocations and the `is_occupied` flag on a bed is a stored
   * value that goes stale when a student moves out. A free bed can therefore be
   * picked, and an occupied one is shown with the current occupant's name so the
   * clash is obvious before saving.
   */
  const bedsForRoom = useMemo(() => {
    const room = occupancy?.buildings
      .flatMap(b => b.rooms)
      .find(r => r.id === form.room);
    if (room) return room.beds;
    return [];
  }, [occupancy, form.room]);

  const selectedBed = bedsForRoom.find(b => b.id === form.bed);
  const bedTaken = selectedBed ? selectedBed.student_id !== null : false;

  /** What this resident owes, from the fee setup for their building and room type. */
  const charges = useMemo(() => {
    if (editId) {
      const existing = rows.find(r => r.id === editId);
      return existing?.charges || null;
    }
    // For a new allocation, quote from an existing resident in the same room so
    // the accountant sees the figure before saving. Falls back to null.
    const inSameRoom = rows.find(r => r.room === form.room && r.charges);
    return inSameRoom?.charges || null;
  }, [editId, rows, form.room]);

  const setField = (key: keyof Form, value: any) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: '' }));
  };

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setEditId(0); setErrors({}); setShowForm(true);
  };

  const openEdit = (row: HostelAllocation) => {
    setForm({
      student: row.student,
      building: row.building,
      room: row.room,
      bed: row.bed,
      start_date: row.start_date || '',
      end_date: row.end_date || '',
      deposit_amount: String(row.deposit_amount || 0),
      is_active: row.is_active,
      remarks: row.remarks || '',
    });
    setEditId(row.id); setErrors({}); setShowForm(true);
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.student) e.student = 'Choose a student';
    if (!form.building) e.building = 'Choose a hostel';
    if (!form.room) e.room = 'Choose a room';
    if (!form.bed) e.bed = 'Choose a bed';
    if (bedTaken && !editId) e.bed = 'That bed already has a student in it';
    if (form.end_date && form.start_date && form.end_date < form.start_date) {
      e.end_date = 'The end date cannot be before the start date';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate() || !selectedYear) return;
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        student: form.student,
        building: form.building,
        room: form.room,
        bed: form.bed,
        academic_year: selectedYear,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        deposit_amount: Number(form.deposit_amount || 0),
        is_active: form.is_active,
        remarks: form.remarks,
      };

      if (editId) await hostelApi.allocations.update(editId, payload);
      else await hostelApi.allocations.create(payload);

      toast.success(editId ? 'Bed updated 🎉' : 'Bed allotted 🎉');
      setShowForm(false);
      load(selectedYear);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(data).forEach(([k, v]: any) => {
          apiErrors[k] = Array.isArray(v) ? v[0] : String(v);
        });
        setErrors(apiErrors);
      } else {
        toast.error('Could not save the bed allotment');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !selectedYear) return;
    setDeleting(true);
    try {
      await hostelApi.allocations.delete(deleteTarget.id);
      toast.success('Bed released 🗑️');
      setDeleteTarget(null);
      load(selectedYear);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not release the bed');
    } finally {
      setDeleting(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = rows.filter(r => {
    if (!q) return true;
    return `${r.student_name || ''} ${r.admission_no || ''} ${r.building_name || ''} ${r.room_label || ''} ${r.bed_no || ''}`
      .toLowerCase().includes(q);
  });

  const activeRows = rows.filter(r => r.is_active);
  const yearName = selectedYear ? (years.find(y => y.id === selectedYear)?.name || '—') : '—';
  const freeBeds = occupancy?.available ?? 0;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🏠" title="Student Hostel Allocation"
        subtitle="Allot a bed — accommodation, mess and other charges follow the room automatically 🛏️"
        badge={{ emoji: '📆', value: yearName, label: 'Session' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🏠" label="Hostels" value={buildings.length} tint="bg-sky-400" hint="school-wide" />
        <StatCard dense theme={theme} emoji="🛏️" label="Beds Allotted" value={rows.length} tint="bg-emerald-400" hint={yearName} />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={activeRows.length} tint="bg-indigo-400" hint={`in ${yearName}`} />
        <StatCard dense theme={theme} emoji="🛏️" label="Total Beds" value={occupancy?.capacity ?? 0} tint="bg-violet-400" hint="school-wide" />
        <StatCard dense theme={theme} emoji="✅" label="Free Beds" value={freeBeds} tint="bg-amber-400" hint={`in ${yearName}`} />
      </div>

      <Panel>
        <div className="p-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-9 h-9 bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 rounded-2xl flex items-center justify-center shrink-0">📆</span>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Academic Year</label>
            <select value={selectedYear} onChange={e => setSelectedYear(e.target.value ? Number(e.target.value) : 0)}
              className={inp}>
              <option value="">Select session</option>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
            </select>
            {occupancy && occupancy.capacity > 0 && (
              <Badge tone={freeBeds === 0 ? 'rose' : 'emerald'}>
                🛏️ {occupancy.occupied}/{occupancy.capacity} beds in use
              </Badge>
            )}
          </div>
          <AddButton theme={theme} onClick={openCreate} label="Allot Bed" />
        </div>
      </Panel>

      {yearNotice && <NoticeBar tone="sky" emoji="📆">{yearNotice}</NoticeBar>}

      {occupancy && freeBeds === 0 && occupancy.capacity > 0 && (
        <NoticeBar tone="amber" emoji="🛏️">
          Every bed is taken. Add a room or a bed on the Hostel page before allotting more
          students, or the list below will start showing conflicts.
        </NoticeBar>
      )}

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <SectionTitle emoji="📋" title="Resident Register"
              sub={`${filtered.length} of ${rows.length} resident${rows.length === 1 ? '' : 's'}`} />
            <SearchInput value={search} onChange={setSearch} placeholder="Search student, room, bed…" />
          </div>
        </div>

        {loading ? (
          <LoadingState theme={theme} label="Loading residents…" />
        ) : rows.length === 0 ? (
          <EmptyState theme={theme} emoji="🏠" title="No beds allotted yet"
            hint="Allot a bed to a student and their hostel charges appear on the fee statement."
            actionLabel="🏠 Allot Bed" onAction={openCreate} />
        ) : !filtered.length ? (
          <EmptyState theme={theme} emoji="🔍" title="No matching residents"
            hint="Try another search term." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Student Hostel Allocation</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Student</Th>
                  <Th className="hidden lg:table-cell">Class</Th>
                  <Th>Hostel</Th><Th>Room</Th><Th>Bed</Th>
                  <Th className="hidden xl:table-cell">From</Th>
                  <Th align="right">Monthly Charge</Th>
                  <Th>Status</Th><Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <Tr key={r.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🎒</span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate">{r.student_name || '—'}</p>
                          {r.admission_no && <p className="text-[10px] font-mono text-slate-400">{r.admission_no}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 hidden lg:table-cell">
                      {r.student_class || '—'}{r.section ? ` · ${r.section}` : ''}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 truncate max-w-[130px]">{r.building_name || '—'}</td>
                    <td className="px-3 py-2.5 text-xs font-mono font-bold text-slate-700">{r.room_label || '—'}</td>
                    <td className="px-3 py-2.5 text-xs font-mono text-slate-600">{r.bed_no || '—'}</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 font-mono hidden xl:table-cell">
                      {r.start_date?.slice(0, 10) || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {r.charges?.total ? (
                        <span className="text-[11px] font-extrabold font-mono text-emerald-700">
                          Rs. {Number(r.charges.total).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-600 font-semibold">not set</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5"><StatusPill active={r.is_active} /></td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(r)}
                        onDelete={() => setDeleteTarget({ id: r.id, name: r.student_name || `#${r.id}` })} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showForm && (
        <Modal emoji="🏠" title={editId ? 'Edit Bed Allotment' : 'Allot Hostel Bed'}
          subtitle="Pick the hostel, room and bed — charges follow the room type"
          size="xl" theme={theme} onClose={() => setShowForm(false)}
          footer={<ModalFooter onCancel={() => setShowForm(false)} onSubmit={handleSave}
            saving={saving} submitLabel={editId ? 'Save Changes' : 'Allot Bed'} theme={theme} />}>
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Student</label>
              <SearchableSelect className={`${inp} ${errors.student ? 'border-rose-300' : ''}`}
                value={form.student || 0} onChange={v => setField('student', v || 0)}
                options={[{ value: 0, label: 'Select student' },
                  ...studentList.map(s => ({ value: s.id, label: `${s.full_name} (${s.admission_no})` }))]} />
              {errors.student && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.student}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Hostel</label>
                <SearchableSelect className={`${inp} ${errors.building ? 'border-rose-300' : ''}`}
                  value={form.building || 0}
                  onChange={v => { setField('building', v || 0); setField('room', 0); setField('bed', 0); }}
                  options={[{ value: 0, label: 'Select hostel' },
                    ...buildings.map(b => ({ value: b.id, label: `${b.name} (${b.type})` }))]} />
                {errors.building && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.building}</p>}
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Room</label>
                <SearchableSelect className={`${inp} ${errors.room ? 'border-rose-300' : ''}`}
                  value={form.room || 0}
                  onChange={v => { setField('room', v || 0); setField('bed', 0); }}
                  options={[{ value: 0, label: form.building ? 'Select room' : 'Pick a hostel first' },
                    ...roomsForBuilding.map(r => ({
                      value: r.id,
                      label: `${buildings.find(b => b.id === r.building)?.code ? `${buildings.find(b => b.id === r.building)!.code}-` : ''}${r.room_no} (${r.room_type})`,
                    }))]} />
                {errors.room && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.room}</p>}
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Bed</label>
                <SearchableSelect className={`${inp} ${errors.bed ? 'border-rose-300' : ''}`}
                  value={form.bed || 0} onChange={v => setField('bed', v || 0)}
                  options={[{ value: 0, label: form.room ? 'Select bed' : 'Pick a room first' },
                    ...bedsForRoom.map(b => ({
                      value: b.id,
                      label: b.student_id
                        ? `${b.bed_no} — taken (${b.student_name})`
                        : `${b.bed_no} — free`,
                    }))]} />
                {errors.bed && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.bed}</p>}
              </div>
            </div>

            {/* Room capacity at a glance, so the person allotting can see how full
                the room is without counting beds by hand. */}
            {form.room > 0 && (() => {
              const room = occupancy?.buildings.flatMap(b => b.rooms).find(r => r.id === form.room);
              if (!room) return null;
              const pct = room.capacity ? Math.round((room.occupied / room.capacity) * 100) : 0;
              const tone = pct >= 100 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500';
              return (
                <div className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="font-bold text-slate-600">
                      🏠 Room {room.room_no} · {room.room_type} · {room.beds.length} bed{room.beds.length === 1 ? '' : 's'}
                    </span>
                    <span className="font-extrabold text-slate-700">
                      {room.occupied} occupied · {room.available} free
                    </span>
                  </div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div className={`h-2 rounded-full ${tone} transition-all`} style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Move-in Date</label>
                <NepaliDateField value={form.start_date} onChange={() => {}}
                  onAdChange={d => setField('start_date', d)} className={inp} placeholder="Session start" />
                <p className="text-[10px] text-slate-400 mt-1">Decides which months are charged</p>
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Move-out Date</label>
                <NepaliDateField value={form.end_date} onChange={() => {}}
                  onAdChange={d => setField('end_date', d)} className={inp}
                  placeholder="No end date" error={errors.end_date} />
                <p className="text-[10px] text-slate-400 mt-1">Set when the student leaves</p>
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Deposit (Rs.)</label>
                <input type="number" min={0} className={inp} value={form.deposit_amount}
                  onChange={e => setField('deposit_amount', e.target.value)} placeholder="0" />
                <p className="text-[10px] text-slate-400 mt-1">One-off, not a monthly fee</p>
              </div>
            </div>

            {/* What this resident will be charged, broken down. A family paying
                Rs. 7,800 should be able to see the bed and the meals separately. */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-50/80 to-indigo-50/50 border border-violet-100">
              <p className="text-xs font-extrabold text-violet-700 font-heading mb-2">🏠 MONTHLY CHARGE FOR THIS ROOM</p>
              {charges && charges.components.length > 0 ? (
                <>
                  <div className="space-y-1">
                    {charges.components.map((c, i) => (
                      <div key={i} className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600">{c.name}</span>
                        <span className="font-mono font-bold text-slate-700">
                          Rs. {Number(c.amount).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 pt-2 border-t border-violet-200 flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-violet-700 uppercase tracking-wider">Total</span>
                    <span className="text-base font-extrabold text-violet-700 font-mono">
                      Rs. {Number(charges.total).toLocaleString()}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-[11px] text-amber-700 font-semibold">
                  ⚠️ No hostel fee is set for this room type yet. Set one on Hostel Fee
                  Setup, or this student is not charged.
                </p>
              )}
            </div>

            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Remarks</label>
              <input type="text" className={inp} value={form.remarks}
                onChange={e => setField('remarks', e.target.value)} placeholder="Optional notes" />
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''} label="bed allotment"
        deleting={deleting} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
