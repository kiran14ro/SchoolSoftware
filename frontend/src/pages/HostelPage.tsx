import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { hostelApi, students, academicYears } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type {
  HostelBuilding, HostelRoom, HostelBed,
  HostelFoodMenu, HostelAttendance, Student, PaginatedResponse, AcademicYear,
} from '../types';
import { pickSessionWithData } from '../utils/sessionFallback';
import toast from 'react-hot-toast';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, TabCards, NoticeBar, SearchInput, Chips,
  Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, StatusPill, Badge, Money,
  AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const STATUS_OPTS = ['Present', 'Absent', 'Late'];

const statusColors: Record<string, string> = {
  Active: 'bg-sky-100 text-[#075985]', Inactive: 'bg-gray-100 text-gray-500',
  Occupied: 'bg-rose-100 text-rose-700', Vacant: 'bg-sky-100 text-[#075985]',
  Present: 'bg-sky-100 text-[#075985]', Absent: 'bg-rose-100 text-rose-700',
  Late: 'bg-amber-100 text-amber-700',
};

const statusEmoji: Record<string, string> = {
  Active: '💚', Inactive: '🛌', Occupied: '🛏️', Vacant: '✨',
  Present: '✅', Absent: '❌', Late: '⏰',
};

const MEAL_EMOJI: Record<string, string> = {
  Breakfast: '🍳', Lunch: '🍛', Dinner: '🍲', Snacks: '🍪',
};

const DAY_EMOJI: Record<string, string> = {
  Sunday: '🌞', Monday: '🌙', Tuesday: '⭐', Wednesday: '💫',
  Thursday: '🌟', Friday: '🎉', Saturday: '🎊',
};

const ROOM_EMOJI: Record<string, string> = {
  Dormitory: '🛌', Single: '🛏️', Double: '🛏️', Triple: '🛏️', VIP: '👑',
};

const BLD_TYPE_EMOJI: Record<string, string> = { Boys: '👦', Girls: '👧', 'Co-ed': '👫' };

// Bed allocation lives on its own screen - it needs the component-wise charge
// breakdown and a move-in date, which does not fit a tab here.
const TABS = [
  { key: '0', label: 'Buildings', desc: 'Hostel buildings & wardens', emoji: '🏢' },
  { key: '1', label: 'Rooms', desc: 'Room types & capacity', emoji: '🚪' },
  { key: '2', label: 'Beds', desc: 'Bed tracking', emoji: '🛏️' },
  { key: '3', label: 'Food Menu', desc: 'Weekly meal planning', emoji: '🍽️' },
  { key: '4', label: 'Attendance', desc: 'Hostel attendance tracking', emoji: '📅' },
];

const ADD_LABELS = [
  'Add Building', 'Add Room', 'Add Bed', 'Add Menu Item', 'Mark Attendance',
];

const SECTIONS = [
  { title: 'Hostel Buildings', emoji: '🏢', hint: 'Each block with its own warden on duty.' },
  { title: 'Rooms', emoji: '🚪', hint: 'Capacity, rent per bed and room type.' },
  { title: 'Beds', emoji: '🛏️', hint: 'Every single bed across your hostels.' },
  { title: 'Food Menu', emoji: '🍽️', hint: 'What the kitchen cooks each day.' },
  { title: 'Attendance', emoji: '📅', hint: 'Daily hostel roll call.' },
];

export default function HostelPage() {
  const { currentYear } = useActiveAcademicYear();
  const [tab, setTab] = useState(0);
  const [toastMsg, setToastMsg] = useState('');

  const [buildings, setBuildings] = useState<HostelBuilding[]>([]);
  const [bldLoading, setBldLoading] = useState(true);
  const [showBldForm, setShowBldForm] = useState(false);
  const [bldForm, setBldForm] = useState<any>({ is_active: true });

  const [rooms, setRooms] = useState<HostelRoom[]>([]);
  const [roomLoading, setRoomLoading] = useState(true);
  const [showRoomForm, setShowRoomForm] = useState(false);
  const [roomForm, setRoomForm] = useState<any>({ has_attached_bathroom: false, is_active: true });

  const [beds, setBeds] = useState<HostelBed[]>([]);
  const [bedLoading, setBedLoading] = useState(true);
  const [showBedForm, setShowBedForm] = useState(false);
  const [bedForm, setBedForm] = useState<any>({});

  const [showAllocForm, setShowAllocForm] = useState(false);
  const [allocForm, setAllocForm] = useState<any>({ is_active: true });
  const [studentList, setStudentList] = useState<Student[]>([]);
  /** Bed counts come from the occupancy report, not the stored `is_occupied`
   *  flag, which goes stale when a student moves out. Residents belong to a
   *  session, so the counts are for the session that actually holds them. */
  const [vacantBeds, setVacantBeds] = useState(0);
  const [liveOccupiedBeds, setLiveOccupiedBeds] = useState(0);
  const [occupancyYear, setOccupancyYear] = useState('');
  const [yearNotice, setYearNotice] = useState('');

  const [foods, setFoods] = useState<HostelFoodMenu[]>([]);
  const [foodLoading, setFoodLoading] = useState(true);
  const [showFoodForm, setShowFoodForm] = useState(false);
  const [foodForm, setFoodForm] = useState<any>({});

  const [attendance, setAttendance] = useState<HostelAttendance[]>([]);
  const [attLoading, setAttLoading] = useState(true);
  const [showAttForm, setShowAttForm] = useState(false);
  const [attForm, setAttForm] = useState<any>({});

  const [deleteId, setDeleteId] = useState(0);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [bldSearch, setBldSearch] = useState('');
  const [bldFilter, setBldFilter] = useState('all');
  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [roomBld, setRoomBld] = useState('all');
  const [bedSearch, setBedSearch] = useState('');
  const [bedFilter, setBedFilter] = useState('all');
  const [allocSearch, setAllocSearch] = useState('');
  const [allocFilter, setAllocFilter] = useState('all');
  const [foodSearch, setFoodSearch] = useState('');
  const [foodFilter, setFoodFilter] = useState('all');
  const [attSearch, setAttSearch] = useState('');
  const [attFilter, setAttFilter] = useState('all');

  const [savingBld, setSavingBld] = useState(false);
  const [savingRoom, setSavingRoom] = useState(false);
  const [savingBed, setSavingBed] = useState(false);
  const [savingAlloc, setSavingAlloc] = useState(false);
  const [savingFood, setSavingFood] = useState(false);
  const [savingAtt, setSavingAtt] = useState(false);

  const showToast = (msg: string) => { setToastMsg(msg); setTimeout(() => setToastMsg(''), 2500); };

  const loadBuildings = () => { setBldLoading(true); hostelApi.buildings.list().then(r => setBuildings(r.data.results || [])).finally(() => setBldLoading(false)); };
  useEffect(() => { loadBuildings(); }, []);

  const handleBldSubmit = async () => {
    if (!bldForm.name?.trim()) { toast.error('Name is required'); return; }
    setSavingBld(true);
    try {
      if (bldForm.id) await hostelApi.buildings.update(bldForm.id, bldForm);
      else await hostelApi.buildings.create(bldForm);
      setShowBldForm(false); setBldForm({ is_active: true }); loadBuildings();
      showToast(bldForm.id ? 'Building updated' : 'Building created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving building'); }
    finally { setSavingBld(false); }
  };

  const loadRooms = () => { setRoomLoading(true); hostelApi.rooms.list().then(r => setRooms(r.data.results || [])).finally(() => setRoomLoading(false)); };
  useEffect(() => { loadRooms(); }, []);

  const handleRoomSubmit = async () => {
    if (!roomForm.building) { toast.error('Building is required'); return; }
    if (!roomForm.room_no?.trim()) { toast.error('Room number is required'); return; }
    if (!roomForm.capacity || roomForm.capacity <= 0) { toast.error('Capacity must be greater than 0'); return; }
    setSavingRoom(true);
    try {
      if (roomForm.id) await hostelApi.rooms.update(roomForm.id, roomForm);
      else await hostelApi.rooms.create(roomForm);
      setShowRoomForm(false); setRoomForm({ has_attached_bathroom: false, is_active: true }); loadRooms();
      showToast(roomForm.id ? 'Room updated' : 'Room created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving room'); }
    finally { setSavingRoom(false); }
  };

  const loadBeds = () => { setBedLoading(true); hostelApi.beds.list().then(r => setBeds(r.data.results || [])).finally(() => setBedLoading(false)); };
  useEffect(() => { loadBeds(); }, []);

  const handleBedSubmit = async () => {
    if (!bedForm.room) { toast.error('Room is required'); return; }
    if (!bedForm.bed_no?.trim()) { toast.error('Bed number is required'); return; }
    setSavingBed(true);
    try {
      if (bedForm.id) await hostelApi.beds.update(bedForm.id, bedForm);
      else await hostelApi.beds.create(bedForm);
      setShowBedForm(false); setBedForm({}); loadBeds();
      showToast(bedForm.id ? 'Bed updated' : 'Bed created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving bed'); }
    finally { setSavingBed(false); }
  };

  /** Live occupancy, refreshed whenever a bed is added or removed. The
   *  globally current session can have no residents while another session has
   *  them, so pick the one that does before counting. */
  const loadVacancy = useCallback(async () => {
    if (!currentYear) return;
    try {
      const years = (await academicYears.list()).data.results || [];
      const pick = await pickSessionWithData(years, currentYear, async y =>
        (await hostelApi.occupancy(y)).data.occupied || 0, 'occupied beds');
      const yearId = pick?.yearId ?? currentYear.id;
      setOccupancyYear(years.find(y => y.id === yearId)?.name || '');
      setYearNotice(pick?.notice || '');
      const occ = await hostelApi.occupancy(yearId);
      setVacantBeds(occ.data.available || 0);
      setLiveOccupiedBeds(occ.data.occupied || 0);
    } catch {
      setVacantBeds(0);
      setLiveOccupiedBeds(0);
    }
  }, [currentYear?.id]);
  useEffect(() => { void loadVacancy(); }, [loadVacancy, beds.length]);

  const loadFood = () => { setFoodLoading(true); hostelApi.foodMenu.list().then(r => setFoods(r.data.results || [])).finally(() => setFoodLoading(false)); };
  useEffect(() => { loadFood(); }, []);

  const handleFoodSubmit = async () => {
    if (!foodForm.day_of_week) { toast.error('Day of week is required'); return; }
    if (!foodForm.meal_type) { toast.error('Meal type is required'); return; }
    setSavingFood(true);
    try {
      if (foodForm.id) await hostelApi.foodMenu.update(foodForm.id, foodForm);
      else await hostelApi.foodMenu.create(foodForm);
      setShowFoodForm(false); setFoodForm({}); loadFood();
      showToast(foodForm.id ? 'Menu item updated' : 'Menu item created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving menu item'); }
    finally { setSavingFood(false); }
  };

  const loadAttendance = () => { setAttLoading(true); Promise.all([
    hostelApi.attendance.list(),
    students.list({ page_size: 500 }),
  ]).then(([a, s]) => {
    setAttendance(a.data.results || []);
    if (!studentList.length) setStudentList(s.data.results || []);
  }).finally(() => setAttLoading(false)); };
  useEffect(() => { loadAttendance(); }, []);

  const handleAttSubmit = async () => {
    if (!attForm.student) { toast.error('Student is required'); return; }
    if (!attForm.date) { toast.error('Date is required'); return; }
    if (!attForm.status) { toast.error('Status is required'); return; }
    setSavingAtt(true);
    try {
      if (attForm.id) await hostelApi.attendance.update(attForm.id, attForm);
      else await hostelApi.attendance.create(attForm);
      setShowAttForm(false); setAttForm({}); loadAttendance();
      showToast(attForm.id ? 'Attendance updated' : 'Attendance created');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error saving attendance'); }
    finally { setSavingAtt(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      if (tab === 0) await hostelApi.buildings.delete(deleteId);
      else if (tab === 1) await hostelApi.rooms.delete(deleteId);
      else if (tab === 2) await hostelApi.beds.delete(deleteId);
      else if (tab === 3) await hostelApi.foodMenu.delete(deleteId);
      else if (tab === 4) await hostelApi.attendance.delete(deleteId);
      showToast('Deleted successfully');
      setShowDelete(false);
      if (tab === 0) loadBuildings(); else if (tab === 1) loadRooms(); else if (tab === 2) loadBeds();
      else if (tab === 3) loadFood(); else if (tab === 4) loadAttendance();
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting'); }
    finally { setDeleting(false); }
  };

  const openDelete = (id: number) => { setDeleteId(id); setShowDelete(true); };

  const openAddNew = () => {
    if (tab === 0) { setBldForm({ is_active: true }); setShowBldForm(true); }
    else if (tab === 1) { setRoomForm({ has_attached_bathroom: false, is_active: true }); setShowRoomForm(true); }
    else if (tab === 2) { setBedForm({}); setShowBedForm(true); }
    else if (tab === 3) { setFoodForm({}); setShowFoodForm(true); }
    else { setAttForm({}); setShowAttForm(true); }
  };

  const bldRows = useMemo(() => {
    const q = bldSearch.trim().toLowerCase();
    return buildings.filter(b => {
      if (bldFilter === 'active' && !b.is_active) return false;
      if (bldFilter === 'inactive' && b.is_active) return false;
      if (!q) return true;
      return `${b.name} ${b.code} ${b.type} ${b.address} ${b.warden_name} ${b.warden_phone}`.toLowerCase().includes(q);
    });
  }, [buildings, bldSearch, bldFilter]);

  const roomRows = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter(r => {
      if (roomBld !== 'all' && String(r.building) !== roomBld) return false;
      if (roomFilter === 'active' && !r.is_active) return false;
      if (roomFilter === 'inactive' && r.is_active) return false;
      if (roomFilter === 'full' && Number(r.current_occupants) < Number(r.capacity)) return false;
      if (roomFilter === 'space' && Number(r.current_occupants) >= Number(r.capacity)) return false;
      if (!q) return true;
      return `${r.room_no} ${r.building_name || ''} ${r.room_type || ''}`.toLowerCase().includes(q);
    });
  }, [rooms, roomSearch, roomFilter, roomBld]);

  const bedRows = useMemo(() => {
    const q = bedSearch.trim().toLowerCase();
    return beds.filter(b => {
      const occupied = b.is_free === undefined ? !!b.is_occupied : !b.is_free;
      if (bedFilter === 'occupied' && !occupied) return false;
      if (bedFilter === 'vacant' && occupied) return false;
      if (!q) return true;
      const room = rooms.find(r => r.id === b.room);
      return `${b.bed_no} ${room?.room_no || ''} ${room?.building_name || ''} ${b.student_name || ''}`.toLowerCase().includes(q);
    });
  }, [beds, bedSearch, bedFilter, rooms]);

  const foodRows = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    return foods.filter(f => {
      if (foodFilter !== 'all' && f.meal_type !== foodFilter) return false;
      if (!q) return true;
      return `${f.day_of_week} ${f.meal_type} ${f.menu_item}`.toLowerCase().includes(q);
    });
  }, [foods, foodSearch, foodFilter]);

  const attRows = useMemo(() => {
    const q = attSearch.trim().toLowerCase();
    return attendance.filter(a => {
      if (attFilter !== 'all' && a.status !== attFilter) return false;
      if (!q) return true;
      return `${a.student_name || ''} ${a.date || ''} ${a.status || ''} ${a.remarks || ''}`.toLowerCase().includes(q);
    });
  }, [attendance, attSearch, attFilter]);

  const occupiedBeds = liveOccupiedBeds;
  const anyLoading = bldLoading || roomLoading || bedLoading || foodLoading || attLoading;

  const activeCount = tab === 0 ? buildings.length : tab === 1 ? rooms.length : tab === 2 ? beds.length : tab === 3 ? foods.length : attendance.length;
  const shownCount = tab === 0 ? bldRows.length : tab === 1 ? roomRows.length : tab === 2 ? bedRows.length : tab === 3 ? foodRows.length : attRows.length;
  const tabCounts = [buildings.length, rooms.length, beds.length, foods.length, attendance.length];
  const totalRecords = tabCounts.reduce((s, n) => s + n, 0);

  const section = SECTIONS[tab];
  const addLabel = ADD_LABELS[tab];

  return (
    <div className="animate-fadeIn space-y-3.5">
      {toastMsg && (
        <div className="fixed top-4 right-4 z-[100] flex items-center gap-2 bg-white/90 backdrop-blur-md shadow-lg shadow-sky-200/50 border border-sky-100 rounded-2xl px-4 py-2.5 text-sm font-bold text-sky-700 animate-slideDown">
          <span>🎉</span>{toastMsg}
        </div>
      )}

      <PageHeader dense theme={theme} emoji="🏠" title="Hostel Management"
        subtitle="Buildings, rooms, beds, meals & roll call — a happy home away from home"
        badge={{ emoji: '🛏️', value: anyLoading ? '—' : totalRecords, label: 'Hostel Records' }} />

      {/* This screen is the physical side of the hostel. The money and the student
          records live on their own screens, so they are linked from here rather
          than left to be found in the sidebar. */}
      <div className="flex flex-wrap gap-2">
        {[
          { to: '/hostel/occupancy', emoji: '🛏️', label: 'Occupancy' },
          { to: '/hostel/allocations', emoji: '🏠', label: 'Student Allocation' },
          { to: '/hostel/fee-setup', emoji: '💰', label: 'Fee Setup' },
        ].map(l => (
          <Link key={l.to} to={l.to}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-600 border border-slate-200 hover:bg-sky-50 hover:border-sky-300 hover:text-sky-700 transition-colors">
            {l.emoji} {l.label}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <StatCard dense theme={theme} emoji="🏢" label="Buildings" value={bldLoading ? '—' : buildings.length} tint="bg-sky-400" hint={bldLoading ? undefined : `${buildings.filter(b => b.is_active).length} active`} />
        <StatCard dense theme={theme} emoji="🚪" label="Rooms" value={roomLoading ? '—' : rooms.length} tint="bg-indigo-400" hint={roomLoading ? undefined : `${rooms.reduce((s, r) => s + Number(r.capacity || 0), 0)} bed slots`} />
        <StatCard dense theme={theme} emoji="🛏️" label="Beds" value={bedLoading ? '—' : beds.length} tint="bg-violet-400" hint={bedLoading ? undefined : `${occupiedBeds} occupied`} />
        <StatCard dense theme={theme} emoji="✅" label="Free Beds" value={vacantBeds} tint="bg-emerald-400"
          hint={occupancyYear ? `in ${occupancyYear}` : 'ready to allot'} />
        <StatCard dense theme={theme} emoji="📅" label="Attendance" value={attLoading ? '—' : attendance.length} tint="bg-rose-400" hint={attLoading ? undefined : `${attendance.filter(a => a.status === 'Present').length} present`} />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
        tabs={TABS.map((t, i) => ({ ...t, count: tabCounts[i] }))}
        active={String(tab)} onChange={k => setTab(Number(k))} />

      {!bldLoading && !buildings.length && (
        <NoticeBar tone="sky" emoji="🏗️">
          No hostel buildings yet — add your first one and start filling it with rooms &amp; beds.
        </NoticeBar>
      )}

      {yearNotice && <NoticeBar tone="sky" emoji="📆">{yearNotice}</NoticeBar>}

      {!!vacantBeds && !bedLoading && (
        <NoticeBar tone="emerald" emoji="🛏️">
          {vacantBeds} bed{vacantBeds === 1 ? '' : 's'} still free — assign a student from the Allocations tab.
        </NoticeBar>
      )}

      <SectionTitle emoji={section.emoji} title={section.title}
        sub={`${shownCount} of ${activeCount} shown · ${section.hint}`}
        right={<AddButton theme={theme} onClick={openAddNew} label={addLabel} />} />

      {/* ---------------- Tab 0: Buildings ---------------- */}
      {tab === 0 && (
        <div className="animate-fadeIn space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={bldSearch} onChange={setBldSearch} placeholder="Search name, code, warden…" />
            <Chips theme={theme} value={bldFilter} onChange={setBldFilter} items={[
              { key: 'all', label: '🌈 All', count: buildings.length },
              { key: 'active', label: '💚 Active', count: buildings.filter(b => b.is_active).length },
              { key: 'inactive', label: '🛌 Inactive', count: buildings.filter(b => !b.is_active).length },
            ]} />
          </div>

          <Panel>
            {bldLoading ? <LoadingState theme={theme} label="Loading buildings…" />
              : !buildings.length ? <EmptyState theme={theme} emoji="🏢" title="No buildings yet"
                  hint="Hostel buildings hold your rooms, beds and wardens. Add the first one to get going."
                  actionLabel="Add Building" onAction={openAddNew} />
                : !bldRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matches found"
                    hint="Try another search term or clear the filters." />
                  : <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Hostel Management</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th>Name</Th>
                          <Th>Code</Th>
                          <Th>Type</Th>
                          <Th className="hidden lg:table-cell">Floors</Th>
                          <Th className="hidden xl:table-cell">Warden</Th>
                          <Th>Status</Th>
                          <Th align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {bldRows.map(b => (
                          <Tr key={b.id} theme={theme}>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🏢</span>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-700 truncate">{b.name}</p>
                                  <p className="text-[11px] text-slate-400 truncate hidden lg:block">{b.address || '—'}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">{b.code || '—'}</span></td>
                            <td className="px-3 py-2.5"><Badge tone="sky">{BLD_TYPE_EMOJI[b.type] || '🏠'} {b.type || '—'}</Badge></td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">🪜 {b.floored ?? '—'}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">
                              <p className="truncate max-w-[140px]">{b.warden_name || '—'}</p>
                              {b.warden_phone && <p className="text-[11px] text-slate-400">{b.warden_phone}</p>}
                            </td>
                            <td className="px-3 py-2.5"><StatusPill active={b.is_active} /></td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => { setBldForm(b); setShowBldForm(true); }} onDelete={() => openDelete(b.id)} />
                            </td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>}
          </Panel>
        </div>
      )}

      {/* ---------------- Tab 1: Rooms ---------------- */}
      {tab === 1 && (
        <div className="animate-fadeIn space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={roomSearch} onChange={setRoomSearch} placeholder="Search room no or type…" />
            <Chips theme={theme} value={roomFilter} onChange={setRoomFilter} items={[
              { key: 'all', label: '🌈 All', count: rooms.length },
              { key: 'active', label: '💚 Active', count: rooms.filter(r => r.is_active).length },
              { key: 'inactive', label: '🛌 Inactive', count: rooms.filter(r => !r.is_active).length },
              { key: 'full', label: '🎉 Full', count: rooms.filter(r => Number(r.current_occupants) >= Number(r.capacity)).length },
              { key: 'space', label: '✨ Space Left', count: rooms.filter(r => Number(r.current_occupants) < Number(r.capacity)).length },
            ]} />
          </div>

          {buildings.length > 0 && (
            <Chips theme={theme} value={roomBld} onChange={setRoomBld} items={[
              { key: 'all', label: '🏠 All buildings', count: rooms.length },
              ...buildings.map(b => ({ key: String(b.id), label: `🏢 ${b.name}`, count: rooms.filter(r => r.building === b.id).length })),
            ]} />
          )}

          <Panel>
            {roomLoading ? <LoadingState theme={theme} label="Loading rooms…" />
              : !rooms.length ? <EmptyState theme={theme} emoji="🚪" title="No rooms yet"
                  hint="Rooms live inside a building — give each one a number, capacity and rent per bed."
                  actionLabel="Add Room" onAction={openAddNew} />
                : !roomRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matches found"
                    hint="Try another search term or clear the filters." />
                  : <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Hostel Management</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th>Room</Th>
                          <Th className="hidden lg:table-cell">Building</Th>
                          <Th>Capacity</Th>
                          <Th>Occupancy</Th>
                          <Th className="hidden xl:table-cell">Rent/Bed</Th>
                          <Th>Type</Th>
                          <Th>Status</Th>
                          <Th align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {roomRows.map(r => {
                          const pct = Math.min(Math.round((Number(r.current_occupants || 0) / (Number(r.capacity) || 1)) * 100), 100);
                          return (
                            <Tr key={r.id} theme={theme}>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-100 to-violet-100 flex items-center justify-center text-sm shrink-0">🚪</span>
                                  <span className="font-mono text-xs font-bold text-slate-700 px-2 py-0.5 rounded-lg bg-slate-100">{r.room_no}</span>
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell truncate max-w-[140px]">{r.building_name || '—'}</td>
                              <td className="px-3 py-2.5 text-xs text-slate-600">🧑‍🤝‍🧑 {r.capacity ?? '—'}</td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2 min-w-[120px]">
                                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-gradient-to-r from-sky-400 to-indigo-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
                                  </div>
                                  <span className="text-[10px] font-bold text-slate-400">{pct}%</span>
                                </div>
                              </td>
                              <td className="px-3 py-2.5 hidden xl:table-cell"><Money value={r.rent_per_bed} /></td>
                              <td className="px-3 py-2.5"><Badge tone="violet">{ROOM_EMOJI[r.room_type] || '🛏️'} {r.room_type || '—'}</Badge></td>
                              <td className="px-3 py-2.5"><StatusPill active={r.is_active} /></td>
                              <td className="px-3 py-2.5">
                                <RowActions onEdit={() => { setRoomForm(r); setShowRoomForm(true); }} onDelete={() => openDelete(r.id)} />
                              </td>
                            </Tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>}
          </Panel>
        </div>
      )}

      {/* ---------------- Tab 2: Beds ---------------- */}
      {tab === 2 && (
        <div className="animate-fadeIn space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={bedSearch} onChange={setBedSearch} placeholder="Search bed or room…" />
            <Chips theme={theme} value={bedFilter} onChange={setBedFilter} items={[
              { key: 'all', label: '🌈 All', count: beds.length },
              { key: 'occupied', label: '🛏️ Occupied', count: occupiedBeds },
              { key: 'vacant', label: '✨ Vacant', count: vacantBeds },
            ]} />
          </div>

          <Panel>
            {bedLoading ? <LoadingState theme={theme} label="Loading beds…" />
              : !beds.length ? <EmptyState theme={theme} emoji="🛏️" title="No beds yet"
                  hint="Beds are the smallest unit in a hostel — add them room by room."
                  actionLabel="Add Bed" onAction={openAddNew} />
                : !bedRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matches found"
                    hint="Try another search term or clear the filters." />
                  : <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Hostel Management</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th>Room</Th>
                          <Th>Bed No</Th>
                          <Th>Status</Th>
                          <Th align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {bedRows.map(b => {
                          const room = rooms.find(r => r.id === b.room);
                          const occupied = b.is_free === undefined ? !!b.is_occupied : !b.is_free;
                          return (
                          <Tr key={b.id} theme={theme}>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🛏️</span>
                                <div className="min-w-0">
                                  <span className="font-bold text-slate-700 truncate block">{room ? `${room.room_no} - ${room.building_name || ''}` : `Room #${b.room}`}</span>
                                  {occupied && b.student_name && <span className="text-[11px] text-slate-400 truncate block">{b.student_name}</span>}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">{b.bed_no}</span></td>
                            <td className="px-3 py-2.5">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${occupied ? statusColors.Occupied : statusColors.Vacant}`}>
                                {statusEmoji[occupied ? 'Occupied' : 'Vacant']} {occupied ? 'Occupied' : 'Vacant'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => { setBedForm(b); setShowBedForm(true); }} onDelete={() => openDelete(b.id)} />
                            </td>
                          </Tr>
                        );})}
                      </tbody>
                    </table>
                  </div>}
          </Panel>
        </div>
      )}

      {/* ---------------- Tab 3: Allocations ---------------- */}
      {/* ---------------- Tab 4: Food Menu ---------------- */}
      {tab === 3 && (
        <div className="animate-fadeIn space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={foodSearch} onChange={setFoodSearch} placeholder="Search menu item or day…" />
            <Chips theme={theme} value={foodFilter} onChange={setFoodFilter} items={[
              { key: 'all', label: '🌈 All', count: foods.length },
              ...MEAL_TYPES.map(m => ({ key: m, label: `${MEAL_EMOJI[m] || '🍽️'} ${m}`, count: foods.filter(f => f.meal_type === m).length })),
            ]} />
          </div>

          <Panel>
            {foodLoading ? <LoadingState theme={theme} label="Loading the weekly menu…" />
              : !foods.length ? <EmptyState theme={theme} emoji="🍽️" title="No menu items yet"
                  hint="Plan breakfast, lunch, dinner and snacks for each day of the week."
                  actionLabel="Add Menu Item" onAction={openAddNew} />
                : !foodRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matches found"
                    hint="Try another search term or clear the filters." />
                  : <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Hostel Management</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th>Day of Week</Th>
                          <Th>Meal Type</Th>
                          <Th>Menu Item</Th>
                          <Th align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {foodRows.map(f => (
                          <Tr key={f.id} theme={theme}>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-sm shrink-0">{DAY_EMOJI[f.day_of_week] || '📅'}</span>
                                <span className="font-bold text-slate-700">{f.day_of_week || '—'}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5"><Badge tone="amber">{MEAL_EMOJI[f.meal_type] || '🍽️'} {f.meal_type || '—'}</Badge></td>
                            <td className="px-3 py-2.5 text-slate-600">{f.menu_item || '—'}</td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => { setFoodForm(f); setShowFoodForm(true); }} onDelete={() => openDelete(f.id)} />
                            </td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>}
          </Panel>
        </div>
      )}

      {/* ---------------- Tab 5: Attendance ---------------- */}
      {tab === 4 && (
        <div className="animate-fadeIn space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={attSearch} onChange={setAttSearch} placeholder="Search student or date…" />
            <Chips theme={theme} value={attFilter} onChange={setAttFilter} items={[
              { key: 'all', label: '🌈 All', count: attendance.length },
              ...STATUS_OPTS.map(s => ({ key: s, label: `${statusEmoji[s]} ${s}`, count: attendance.filter(a => a.status === s).length })),
            ]} />
          </div>

          <Panel>
            {attLoading ? <LoadingState theme={theme} label="Loading attendance…" />
              : !attendance.length ? <EmptyState theme={theme} emoji="📅" title="No attendance yet"
                  hint="Mark each student's hostel attendance daily to keep the wardens happy."
                  actionLabel="Mark Attendance" onAction={openAddNew} />
                : !attRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matches found"
                    hint="Try another search term or clear the filters." />
                  : <div className="overflow-x-auto">
                    <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Hostel Management</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th>Date</Th>
                          <Th>Student</Th>
                          <Th>Status</Th>
                          <Th className="hidden lg:table-cell">In</Th>
                          <Th className="hidden lg:table-cell">Out</Th>
                          <Th className="hidden xl:table-cell">Remarks</Th>
                          <Th align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {attRows.map(a => (
                          <Tr key={a.id} theme={theme}>
                            <td className="px-3 py-2.5 text-xs text-slate-500">📅 {a.date || '—'}</td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-100 to-sky-100 flex items-center justify-center text-sm shrink-0">🧑‍🎓</span>
                                <span className="font-bold text-slate-700 truncate">{a.student_name || '—'}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusColors[a.status] || 'bg-gray-100 text-gray-500'}`}>
                                {statusEmoji[a.status] || '📌'} {a.status || '—'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{a.in_time || '—'}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{a.out_time || '—'}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-400 max-w-[160px] truncate hidden xl:table-cell">{a.remarks || '—'}</td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => { setAttForm(a); setShowAttForm(true); }} onDelete={() => openDelete(a.id)} />
                            </td>
                          </Tr>
                        ))}
                      </tbody>
                    </table>
                  </div>}
          </Panel>
        </div>
      )}

      {/* ============ MODALS ============ */}

      {showBldForm && (
        <Modal theme={theme} emoji={bldForm.id ? '✏️' : '🏢'}
          title={bldForm.id ? 'Edit Building' : 'New Building'}
          subtitle="A hostel block with its own warden"
          onClose={() => setShowBldForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowBldForm(false)} onSubmit={handleBldSubmit} saving={savingBld} submitLabel={bldForm.id ? 'Save Changes' : 'Create Building'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required><input className={inp} value={bldForm.name || ''} placeholder="e.g. Block A" onChange={e => setBldForm({ ...bldForm, name: e.target.value })} /></Field>
              <Field label="Code" required><input className={inp} value={bldForm.code || ''} placeholder="e.g. BLK-A" onChange={e => setBldForm({ ...bldForm, code: e.target.value })} /></Field>
            </div>
            <Field label="Address"><input className={inp} value={bldForm.address || ''} placeholder="Street / locality" onChange={e => setBldForm({ ...bldForm, address: e.target.value })} /></Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Type">
                <SearchableSelect className={inp} value={bldForm.type || ''} onChange={(val) => setBldForm({ ...bldForm, type: val })}
                  options={[{ value: '', label: 'Select' }, { value: 'Boys', label: '👦 Boys' }, { value: 'Girls', label: '👧 Girls' }, { value: 'Co-ed', label: '👫 Co-ed' }]} />
              </Field>
              <Field label="Floors"><input type="number" className={inp} value={bldForm.floored || ''} placeholder="e.g. 3" onChange={e => setBldForm({ ...bldForm, floored: Number(e.target.value) })} /></Field>
            </div>

            <GroupLabel emoji="🧑‍🏫">Warden on duty</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Warden Name"><input className={inp} value={bldForm.warden_name || ''} placeholder="Full name" onChange={e => setBldForm({ ...bldForm, warden_name: e.target.value })} /></Field>
              <Field label="Warden Phone"><input className={inp} value={bldForm.warden_phone || ''} placeholder="98XXXXXXXX" onChange={e => setBldForm({ ...bldForm, warden_phone: e.target.value })} /></Field>
            </div>

            <ToggleRow checked={bldForm.is_active} onChange={v => setBldForm({ ...bldForm, is_active: v })}
              title="Active" sub="This building is currently in use" />
          </div>
        </Modal>
      )}

      {showRoomForm && (
        <Modal theme={theme} emoji={roomForm.id ? '✏️' : '🚪'}
          title={roomForm.id ? 'Edit Room' : 'New Room'}
          subtitle="Capacity, rent and room type inside a building"
          onClose={() => setShowRoomForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowRoomForm(false)} onSubmit={handleRoomSubmit} saving={savingRoom} submitLabel={roomForm.id ? 'Save Changes' : 'Create Room'} />}>
          <div className="space-y-4">
            <Field label="Building" required>
              <SearchableSelect className={inp} value={roomForm.building || ''} onChange={(val) => setRoomForm({ ...roomForm, building: Number(val) })}
                options={[{ value: 0, label: 'Select Building' }, ...buildings.map(b => ({ value: b.id, label: b.name }))]} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Room No" required><input className={inp} value={roomForm.room_no || ''} placeholder="e.g. 101" onChange={e => setRoomForm({ ...roomForm, room_no: e.target.value })} /></Field>
              <Field label="Floor"><input type="number" className={inp} value={roomForm.floor || ''} onChange={e => setRoomForm({ ...roomForm, floor: Number(e.target.value) })} /></Field>
              <Field label="Capacity"><input type="number" className={inp} value={roomForm.capacity || ''} onChange={e => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })} /></Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Rent per Bed (Rs.)"><input type="number" className={inp} value={roomForm.rent_per_bed || ''} onChange={e => setRoomForm({ ...roomForm, rent_per_bed: Number(e.target.value) })} /></Field>
              <Field label="Room Type">
                <SearchableSelect className={inp} value={roomForm.room_type || ''} onChange={(val) => setRoomForm({ ...roomForm, room_type: val })}
                  options={[{ value: '', label: 'Select' }, { value: 'Single', label: '🛏️ Single' }, { value: 'Shared', label: '🛏️ Shared' }, { value: 'Dormitory', label: '🛌 Dormitory' }]} />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ToggleRow checked={roomForm.has_attached_bathroom} onChange={v => setRoomForm({ ...roomForm, has_attached_bathroom: v })} title="Attached Bathroom" />
              <ToggleRow checked={roomForm.is_active} onChange={v => setRoomForm({ ...roomForm, is_active: v })} title="Active" />
            </div>
          </div>
        </Modal>
      )}

      {showBedForm && (
        <Modal theme={theme} emoji={bedForm.id ? '✏️' : '🛏️'}
          title={bedForm.id ? 'Edit Bed' : 'New Bed'}
          subtitle="A single sleeping spot inside a room"
          onClose={() => setShowBedForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowBedForm(false)} onSubmit={handleBedSubmit} saving={savingBed} submitLabel={bedForm.id ? 'Save Changes' : 'Create Bed'} />}>
          <div className="space-y-4">
            <GroupLabel emoji="🛏️">Where does this bed live?</GroupLabel>
            <Field label="Room" required>
              <SearchableSelect className={inp} value={bedForm.room || ''} onChange={(val) => setBedForm({ ...bedForm, room: Number(val) })}
                options={[{ value: 0, label: 'Select Room' }, ...rooms.map(r => ({ value: r.id, label: `${r.room_no} - ${r.building_name || ''}` }))]} />
            </Field>
            <Field label="Bed No" required><input className={inp} value={bedForm.bed_no || ''} placeholder="e.g. A1" onChange={e => setBedForm({ ...bedForm, bed_no: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {showFoodForm && (
        <Modal theme={theme} emoji={foodForm.id ? '✏️' : '🍽️'}
          title={foodForm.id ? 'Edit Menu Item' : 'New Menu Item'}
          subtitle="What the kitchen cooks — day, meal and dish"
          onClose={() => setShowFoodForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowFoodForm(false)} onSubmit={handleFoodSubmit} saving={savingFood} submitLabel={foodForm.id ? 'Save Changes' : 'Create Item'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Day of Week" required>
                <SearchableSelect className={inp} value={foodForm.day_of_week || ''} onChange={(val) => setFoodForm({ ...foodForm, day_of_week: val })}
                  options={[{ value: '', label: 'Select Day' }, ...DAYS.map(d => ({ value: d, label: `${DAY_EMOJI[d]} ${d}` }))]} />
              </Field>
              <Field label="Meal Type" required>
                <SearchableSelect className={inp} value={foodForm.meal_type || ''} onChange={(val) => setFoodForm({ ...foodForm, meal_type: val })}
                  options={[{ value: '', label: 'Select' }, ...MEAL_TYPES.map(m => ({ value: m, label: `${MEAL_EMOJI[m]} ${m}` }))]} />
              </Field>
            </div>
            <Field label="Menu Item" required><input className={inp} value={foodForm.menu_item || ''} placeholder="e.g. Dal bhat, tarkari & achar" onChange={e => setFoodForm({ ...foodForm, menu_item: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {showAttForm && (
        <Modal theme={theme} emoji={attForm.id ? '✏️' : '📅'}
          title={attForm.id ? 'Edit Attendance' : 'Mark Attendance'}
          subtitle="Daily hostel roll call for a student"
          onClose={() => setShowAttForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowAttForm(false)} onSubmit={handleAttSubmit} saving={savingAtt} submitLabel={attForm.id ? 'Save Changes' : 'Mark Attendance'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Student" required>
                <SearchableSelect className={inp} value={attForm.student || ''} onChange={(val) => setAttForm({ ...attForm, student: Number(val) })}
                  options={[{ value: 0, label: 'Select Student' }, ...studentList.map(s => ({ value: s.id, label: `${s.admission_no} - ${s.full_name}` }))]} />
              </Field>
              <NepaliDateField label="Date" required value={attForm.date || ''} onChange={v => setAttForm({ ...attForm, date: v })} />
            </div>
            <Field label="Status" required>
              <SearchableSelect className={inp} value={attForm.status || ''} onChange={(val) => setAttForm({ ...attForm, status: val })}
                options={[{ value: '', label: 'Select' }, ...STATUS_OPTS.map(s => ({ value: s, label: `${statusEmoji[s]} ${s}` }))]} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="In Time"><input type="time" className={inp} value={attForm.in_time || ''} onChange={e => setAttForm({ ...attForm, in_time: e.target.value })} /></Field>
              <Field label="Out Time"><input type="time" className={inp} value={attForm.out_time || ''} onChange={e => setAttForm({ ...attForm, out_time: e.target.value })} /></Field>
            </div>
            <Field label="Remarks"><input className={inp} value={attForm.remarks || ''} placeholder="Optional note" onChange={e => setAttForm({ ...attForm, remarks: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDelete} name="this item" label={TABS[tab].label} deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDelete(false)} />

    </div>
  );
}
