import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import {
  students, classrooms, academicYears, sections as sectionsApi,
  studentTypes, studentBatches, studentGroups, studentSubtypes,
  studentCastes, studentHobbies, guardianRelations, guardianGroups,
  transportApi, hostelApi,
} from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type {
  ClassRoom, AcademicYear, Section, StudentType, StudentBatch,
  StudentGroup, StudentSubtype, StudentCaste, StudentHobby,
  GuardianRelation, GuardianGroup, Route, Stop, Vehicle,
  HostelBuilding, HostelRoom, HostelBed,
} from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import { autoNepali } from '../utils/nepaliTranslit';
import {
  THEMES, type Theme, themeInputCls, PageHeader, Panel,
  Field, ToggleRow, GroupLabel, LoadingState, EmptyState,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const EMPTY_FORM: Record<string, any> = {
  admission_no: '', roll_no: '', symbol_no: '', registration_no: '', emis_code: '',
  first_name: '', middle_name: '', last_name: '', nepali_name: '',
  date_of_birth: '', date_of_birth_bs: '', gender: 'M', blood_group: '',
  birth_place: '', nationality: 'Nepali', religion: 'Hindu', mother_tongue: 'Nepali',
  phone: '', email: '', address: '',
  perm_province: '', perm_district: '', perm_municipality: '', perm_ward_no: '',
  admission_date: '', admission_date_bs: '', academic_year: 0,
  current_class: 0, section: 0,
  previous_school: '', tc_no: '',
  father_name: '', father_occupation: '', father_phone: '',
  mother_name: '', mother_occupation: '', mother_phone: '',
  guardian_name: '', guardian_relation: '', guardian_phone: '',
  annual_income: '', is_active: true, is_scholarship: false, scholarship_percent: 0,
  is_bus_holder: false, is_hosteler: false,
  transport_route: 0, transport_stop: 0, transport_vehicle: 0,
  hostel_building: 0, hostel_room: 0, hostel_bed: 0,
  student_type: 0, batch: 0, group: 0, subtype: 0,
  caste_setting: 0, hobby: 0, guardian_group: 0, guardian_relation_setting: 0,
};

const PROVINCES = [
  { value: '1', label: 'Koshi' }, { value: '2', label: 'Madhesh' },
  { value: '3', label: 'Bagmati' }, { value: '4', label: 'Gandaki' },
  { value: '5', label: 'Lumbini' }, { value: '6', label: 'Karnali' },
  { value: '7', label: 'Sudurpashchim' },
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

const TABS = [
  { key: 'personal', label: 'Personal', icon: '👤' },
  { key: 'family', label: 'Family', icon: '👨‍👩‍👧' },
  { key: 'academic', label: 'Academic', icon: '📚' },
  { key: 'address', label: 'Address', icon: '📍' },
] as const;

type TabKey = typeof TABS[number]['key'];

/** Who the occupancy report says is sleeping in a given bed. */
type BedOccupant = {
  student_id: number | null;
  student_name: string | null;
  admission_no: string | null;
};

/** One form for both jobs. Create and edit differ only in where the record comes
 *  from and which endpoint saves it, and a second edit form would drift. */
export default function StudentFormPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const editId = Number(id) || 0;
  const editMode = editId > 0;
  const { currentYear } = useActiveAcademicYear();

  const [form, setForm] = useState<Record<string, any>>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<TabKey>('personal');
  const [booting, setBooting] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [allClasses, setAllClasses] = useState<ClassRoom[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [allSections, setAllSections] = useState<Section[]>([]);
  const [types, setTypes] = useState<StudentType[]>([]);
  const [batches, setBatches] = useState<StudentBatch[]>([]);
  const [groups, setGroups] = useState<StudentGroup[]>([]);
  const [subtypes, setSubtypes] = useState<StudentSubtype[]>([]);
  const [castes, setCastes] = useState<StudentCaste[]>([]);
  const [hobbies, setHobbies] = useState<StudentHobby[]>([]);
  const [gRelations, setGRelations] = useState<GuardianRelation[]>([]);
  const [gGroups, setGGroups] = useState<GuardianGroup[]>([]);

  const [routes, setRoutes] = useState<Route[]>([]);
  const [routeStops, setRouteStops] = useState<Stop[]>([]);
  const [activeVehicles, setActiveVehicles] = useState<Vehicle[]>([]);
  const [busSeats, setBusSeats] = useState<Record<number, number>>({});
  const [hostelBuildings, setHostelBuildings] = useState<HostelBuilding[]>([]);
  const [hostelRooms, setHostelRooms] = useState<HostelRoom[]>([]);
  const [hostelBeds, setHostelBeds] = useState<HostelBed[]>([]);
  /** bed id -> who is on it this session, so a clash can name its owner. */
  const [bedOccupants, setBedOccupants] = useState<Record<number, BedOccupant>>({});

  /** A bed held by this very student is not a conflict, it is their own bed. Without
   *  this carve-out the edit form flagged and blocked the student it was showing. */
  const takenBedIds = useMemo(
    () => new Set(Object.keys(bedOccupants)
      .map(Number)
      .filter(id => bedOccupants[id].student_id && bedOccupants[id].student_id !== editId)),
    [bedOccupants, editId]);

  /** "Bed 04 of room 101" for the clash message, or the bare number if unknown. */
  const bedLabel = (bedId: number) => {
    const bed = hostelBeds.find(b => b.id === bedId);
    if (!bed) return 'That bed';
    const room = hostelRooms.find(r => r.id === bed.room);
    return room ? `Bed ${bed.bed_no} of room ${room.room_no}` : `Bed ${bed.bed_no}`;
  };
  const bedOwner = (bedId: number) => {
    const o = bedOccupants[bedId];
    return o?.student_name
      ? `${o.student_name}${o.admission_no ? ` (${o.admission_no})` : ''}`
      : 'another student';
  };

  const filteredSections = useMemo(
    () => allSections.filter(s => (s.class_rooms || []).includes(form.current_class)),
    [allSections, form.current_class]);

  const setField = (key: string, val: any) => {
    setForm(f => {
      const next = { ...f, [key]: val };
      if (key === 'first_name' || key === 'middle_name' || key === 'last_name') {
        const prevName = [f.first_name, f.middle_name, f.last_name].filter(Boolean).join(' ');
        const nextName = [next.first_name, next.middle_name, next.last_name].filter(Boolean).join(' ');
        next.nepali_name = autoNepali(prevName, nextName, f.nepali_name || '');
      }
      return next;
    });
    setErrors(e => ({ ...e, [key]: '' }));
  };

  /** Loading never blocks the form. A lookup that fails just means one dropdown
   *  is empty; a clerk should still be able to enter a student's name. */
  useEffect(() => {
    Promise.allSettled([
      classrooms.list({ page_size: 500 }),
      academicYears.list(),
      sectionsApi.list({ page_size: 500 }),
      studentTypes.list(),
      studentBatches.list(),
      studentGroups.list(),
      studentSubtypes.list(),
      studentCastes.list(),
      studentHobbies.list(),
      guardianRelations.list(),
      guardianGroups.list(),
      transportApi.routes.list({ is_active: true, page_size: 500 }),
      transportApi.vehicles.list({ is_active: true, page_size: 500 }),
      hostelApi.buildings.list({ is_active: true, page_size: 500 }),
      hostelApi.rooms.list({ is_active: true, page_size: 500 }),
      hostelApi.beds.list({ page_size: 500 }),
    ]).then(results => {
      /** allSettled hands back one { status, value } per entry, so the response
       *  has to be read through `value`. Endpoints that skip pagination answer
       *  with a bare array, so accept both shapes. */
      const rows = (i: number): any[] => {
        const r = results[i];
        if (r.status !== 'fulfilled') return [];
        const data = r.value?.data;
        return Array.isArray(data) ? data : data?.results || [];
      };
      setAllClasses(rows(0)); setYears(rows(1)); setAllSections(rows(2));
      setTypes(rows(3)); setBatches(rows(4)); setGroups(rows(5));
      setSubtypes(rows(6)); setCastes(rows(7)); setHobbies(rows(8));
      setGRelations(rows(9)); setGGroups(rows(10));
      setRoutes(rows(11)); setActiveVehicles(rows(12));
      setHostelBuildings(rows(13)); setHostelRooms(rows(14)); setHostelBeds(rows(15));
    }).finally(() => { if (!editMode) setBooting(false); });
  }, []);

  // The admission number is a preview so the clerk can see it, but the server
  // assigns the real one on save. Failing here must not block the form. On edit
  // the stored number stands and is shown read-only from the record instead.
  useEffect(() => {
    if (booting || editMode) return;
    students.nextAdmissionNo()
      .then(({ data }) => setForm(f => ({ ...f, admission_no: data.admission_no })))
      .catch(() => { /* the server will assign it anyway */ });
  }, [booting, editMode]);

  // Edit: pull the whole record, including the live bus and bed, so the form
  // opens showing what the student actually has this session.
  useEffect(() => {
    if (!editMode) return;
    let live = true;
    students.get(editId)
      .then(({ data }) => {
        if (!live) return;
        setForm({
          ...EMPTY_FORM,
          ...data,
          // The detail endpoint returns names as well; the selects need the ids.
          transport_route: data.transport_route || 0,
          transport_stop: data.transport_stop || 0,
          transport_vehicle: data.transport_vehicle || 0,
          hostel_building: data.hostel_building_id || 0,
          hostel_room: data.hostel_room_id || 0,
          hostel_bed: data.hostel_bed_id || 0,
          current_class: data.current_class || 0,
          section: data.section || 0,
          student_type: data.student_type || 0,
          batch: data.batch || 0,
          group: data.group || 0,
          subtype: data.subtype || 0,
          caste_setting: data.caste_setting || 0,
          hobby: data.hobby || 0,
          guardian_group: data.guardian_group || 0,
          guardian_relation_setting: data.guardian_relation_setting || 0,
          guardian_relation: data.guardian_relation || '',
          scholarship_percent: data.scholarship_percent || 0,
        });
        if (live) setBooting(false);
      })
      .catch(err => {
        if (live) setLoadError(err?.response?.status === 404
          ? 'That student no longer exists.'
          : 'Could not load the student record.');
        if (live) setBooting(false);
      });
    return () => { live = false; };
  }, [editId, editMode]);

  useEffect(() => {
    if (currentYear && !form.academic_year) {
      setForm(f => ({ ...f, academic_year: currentYear.id }));
    }
  }, [currentYear?.id, form.academic_year]);

  const loadRouteStops = useCallback((routeId: number) => {
    if (!routeId) { setRouteStops([]); return; }
    let live = true;
    transportApi.stops.list({ route: routeId })
      .then(r => { if (live) setRouteStops(r.data.results || []); })
      .catch(() => { if (live) setRouteStops([]); });
    return () => { live = false; };
  }, []);

  useEffect(() => loadRouteStops(form.transport_route), [form.transport_route, loadRouteStops]);

  // Beds taken and bus seats used, both per session. Read live rather than from
  // the stored flags, which go stale when a student moves out.
  useEffect(() => {
    const year = form.academic_year;
    if (!year) { setBedOccupants({}); setBusSeats({}); return; }
    let live = true;

    hostelApi.occupancy(year)
      .then(r => {
        if (!live) return;
        const occupants: Record<number, BedOccupant> = {};
        for (const b of r.data.buildings || [])
          for (const room of b.rooms || [])
            for (const bed of room.beds || [])
              occupants[bed.id] = {
                student_id: bed.student_id ?? null,
                student_name: bed.student_name || null,
                admission_no: bed.admission_no || null,
              };
        setBedOccupants(occupants);
      })
      .catch(() => { if (live) setBedOccupants({}); });

    transportApi.allocations.list({ academic_year: year, page_size: 500 })
      .then(r => {
        if (!live) return;
        const counts: Record<number, number> = {};
        for (const a of r.data.results || [])
          if (a.is_active && a.vehicle) counts[a.vehicle] = (counts[a.vehicle] || 0) + 1;
        setBusSeats(counts);
      })
      .catch(() => { if (live) setBusSeats({}); });

    return () => { live = false; };
  }, [form.academic_year]);

  const selectedFare = useMemo(() => {
    const stop = routeStops.find(s => s.id === form.transport_stop);
    if (stop && Number(stop.fare_from_start)) return Number(stop.fare_from_start);
    const route = routes.find(r => r.id === form.transport_route);
    return route ? Number(route.fare_amount || 0) : 0;
  }, [routeStops, routes, form.transport_stop, form.transport_route]);

  const selectedBus = activeVehicles.find(v => v.id === form.transport_vehicle);
  const seatsOnBus = form.transport_vehicle ? (busSeats[form.transport_vehicle] || 0) : 0;
  /** Warns rather than blocks: the seat is confirmed on the Transport screen,
   *  and a school may deliberately overbook for a short trip. */
  const busFull = !!selectedBus && seatsOnBus >= Number(selectedBus.capacity || 0);

  const setRoute = (routeId: number) => {
    setForm(f => ({ ...f, transport_route: routeId || 0, transport_stop: 0 }));
    setErrors(e => ({ ...e, transport_route: '' }));
  };
  const setHostelBuilding = (id: number) => {
    setForm(f => ({ ...f, hostel_building: id || 0, hostel_room: 0, hostel_bed: 0 }));
  };
  const setHostelRoom = (id: number) => {
    setForm(f => ({ ...f, hostel_room: id || 0, hostel_bed: 0 }));
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.first_name.trim()) e.first_name = 'Required';
    if (!form.last_name.trim()) e.last_name = 'Required';
    if (!form.date_of_birth_bs) e.date_of_birth_bs = 'Required';
    if (!form.gender) e.gender = 'Required';
    if (!form.current_class) e.current_class = 'Select class';
    if (!form.academic_year) e.academic_year = 'Select session';
    if (form.is_bus_holder && !form.transport_route) e.transport_route = 'Select a route for the bus holder';
    if (form.is_hosteler && !form.hostel_room) e.hostel_room = 'Select a room';
    if (form.is_hosteler && form.hostel_bed && takenBedIds.has(form.hostel_bed)) {
      e.hostel_bed = 'That bed is already taken';
    }
    setErrors(e);
    if (Object.keys(e).length) {
      // Send the clerk to the tab that holds the problem, so a required field on
      // the Address step is not missed while they sit on Personal.
      if (['father_name', 'father_phone', 'mother_name', 'mother_phone',
           'guardian_name', 'guardian_relation', 'guardian_phone'].some(k => e[k])) setTab('family');
      else if (['current_class', 'academic_year'].some(k => e[k])) setTab('academic');
      else if (['perm_ward_no', 'perm_municipality', 'perm_district',
               'perm_province'].some(k => e[k])) setTab('address');
      else setTab('personal');
    }
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) {
      toast.error('Fill in the highlighted fields');
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...form };
      // A blank pickup point, bus or bed is a real answer ("not chosen yet"),
      // not a missing field, so these survive the zero-strip. Dropping them would
      // make the server keep a previous allocation instead of clearing it.
      const serviceKeys = ['transport_route', 'transport_stop', 'transport_vehicle',
                           'hostel_building', 'hostel_room', 'hostel_bed'];
      // Create strips blanks so the model applies its own defaults instead of
      // receiving fifty empty strings. Edit must NOT strip: PATCH treats an
      // omitted field as "leave it alone", which would make it impossible to
      // clear a value such as a middle name or an old phone number.
      if (!editMode) {
        Object.keys(payload).forEach(k => {
          if (serviceKeys.includes(k)) return;
          if (payload[k] === '' || payload[k] === 0) delete payload[k];
        });
      }
      // Read-only on the form; the server owns these and would ignore them anyway.
      if (editMode) {
        delete payload.id;
        delete payload.full_name;

        // The form writes "no batch / no group / ..." as 0, but to the API 0 is
        // a primary key, not "none": every edit that had one of these empty came
        // back 400 `Invalid pk "0" - object does not exist.` and the WHOLE save
        // was rejected, so the record could not be edited at all. All of them are
        // null=True, so null is the honest "clear it" value - dropping the key
        // instead (what create does) would silently leave the old value behind,
        // which is exactly what the strip above is careful not to do.
        const nullableFks = [
          'academic_year', 'current_class', 'section', 'student_type',
          'batch', 'group', 'subtype', 'caste_setting', 'hobby',
          'guardian_group', 'guardian_relation_setting',
        ];
        nullableFks.forEach(k => {
          if (payload[k] === 0 || payload[k] === '0') payload[k] = null;
        });
      }

      const res = editMode
        ? await students.update(editId, payload)
        : await students.create(payload);
      toast.success(editMode
        ? `✅ ${res.data.full_name || 'Student'} updated`
        : `🎉 ${res.data.full_name || 'Student'} enrolled`);
      navigate('/students');
    } catch (err: any) {
      const data = err?.response?.data;
      if (data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(data).forEach(([k, v]: any) => {
          apiErrors[k] = Array.isArray(v) ? v[0] : String(v);
        });
        setErrors(apiErrors);
        toast.error('Check the highlighted fields');
      } else {
        toast.error('Could not save the student');
      }
    } finally {
      setSaving(false);
    }
  };

  const errCls = (key: string) => (errors[key] ? 'border-rose-300 bg-rose-50' : '');

  const fieldShell = (label: string, key: string, required: boolean, control: React.ReactNode) => (
    <div>
      <Field label={label} required={required}>{control}</Field>
      {errors[key] && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors[key]}</p>}
    </div>
  );

  const inputField = (label: string, key: string, type = 'text', required = false) =>
    fieldShell(label, key, required,
      <input type={type} className={`${inp} ${errCls(key)}`}
        value={form[key] || ''} onChange={e => setField(key, e.target.value)} />);

  const selectField = (label: string, key: string, options: { value: any; label: string }[], required = false) =>
    fieldShell(label, key, required,
      <SearchableSelect className={inp} value={form[key] || 0}
        onChange={val => setField(key, val || 0)}
        options={[{ value: 0, label: 'Select' }, ...options]} />);

  const fileField = (label: string, accept?: string) => (
    <Field label={label}>
      <input type="file" accept={accept}
        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-sky-50 file:text-sky-600 hover:file:bg-sky-100 cursor-pointer" />
    </Field>
  );

  const tabIdx = TABS.findIndex(t => t.key === tab);

  if (loadError) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="⚠️" title="Edit Student" subtitle={loadError}
          badge={{ emoji: '🚫', value: 'Blocked', label: 'Status' }} />
        <Panel>
          <EmptyState theme={theme} emoji="🔍" title="Nothing to edit here"
            hint={loadError} />
          <div className="flex justify-center">
            <button onClick={() => navigate('/students')}
              className={`px-4 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-md ${theme.btnShadow}`}>
              ← Back to students
            </button>
          </div>
        </Panel>
      </div>
    );
  }

  if (booting) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="🧑‍🎓"
          title={editMode ? 'Edit Student' : 'Add Student'} subtitle="Loading…" />
        <Panel><LoadingState theme={theme} label={editMode ? 'Loading the record…' : 'Preparing the form…'} /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji={editMode ? '✏️' : '🧑‍🎓'}
        title={editMode ? `Edit ${form.first_name || 'Student'}`.trim() : 'Add Student'}
        subtitle={editMode
          ? 'Change a record and save — bus and bed move with it'
          : 'Enrol a new student — identity, family, class and services'}
        badge={{ emoji: '📆', value: form.admission_no || 'auto', label: 'Admission No' }} />

      {/* Step pills. Tabs rather than one long scroll because a five-section
          form is otherwise a wall, and the services questions are easy to miss
          at the bottom of it. */}
      <div className="flex gap-1.5 flex-wrap">
        {TABS.map((t, i) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              tab === t.key
                ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>
            {t.icon} {t.label}
            {i < TABS.length - 1 && <span className="ml-1 opacity-40">›</span>}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[11px] text-slate-400 font-semibold">
          Step {tabIdx + 1} of {TABS.length}
        </p>
        <div className="flex gap-2">
          <button onClick={() => navigate('/students')}
            className="px-4 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 rounded-xl transition-colors">
            ← Back to students
          </button>
          {tabIdx < TABS.length - 1 && (
            <button onClick={() => setTab(TABS[tabIdx + 1].key)}
              className="px-4 py-2 text-sm font-bold text-sky-600 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors">
              Next →
            </button>
          )}
          <button onClick={handleSubmit} disabled={saving}
            className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all disabled:opacity-50`}>
            {saving ? 'Saving…' : editMode ? '✓ Update Student' : '✓ Create Student'}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {tab === 'personal' && (
          <>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🆔">Identity &amp; Admission</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                <div>
                  <Field label="Admission No">
                    <div className="relative">
                      <input type="text" readOnly
                        className={`${inp} cursor-not-allowed bg-slate-100/80 pr-9 font-mono font-bold tracking-wide text-slate-500`}
                        value={form.admission_no || ''} placeholder="Assigned automatically" />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-slate-400"
                        title="Generated automatically by the server">🔒</span>
                    </div>
                  </Field>
                </div>
                {inputField('Roll No', 'roll_no')}
                {inputField('Symbol No', 'symbol_no')}
                {inputField('Registration No', 'registration_no')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {inputField('EMIS Code', 'emis_code')}
                <NepaliDateField label="Admission Date (BS)" value={form.admission_date_bs || ''}
                  onChange={v => setField('admission_date_bs', v)}
                  onAdChange={v => setField('admission_date', v)} error={errors.admission_date_bs} />
                {selectField('Academic Year', 'academic_year',
                  years.map(y => ({ value: y.id, label: y.name + (y.is_current ? ' (Current)' : '') })), true)}
              </div>
            </div>

            <div className={SOFT_CARD}>
              <GroupLabel emoji="👤">Personal Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                {inputField('First Name', 'first_name', 'text', true)}
                {inputField('Middle Name', 'middle_name')}
                {inputField('Last Name', 'last_name', 'text', true)}
                {inputField('Nepali Name', 'nepali_name')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                <NepaliDateField label="DOB (BS)" value={form.date_of_birth_bs || ''}
                  onChange={v => setField('date_of_birth_bs', v)}
                  onAdChange={v => setField('date_of_birth', v)} required error={errors.date_of_birth_bs} />
                {selectField('Gender', 'gender', [
                  { value: 'M', label: '👨 Male' }, { value: 'F', label: '👩 Female' },
                  { value: 'O', label: '🧑 Other' },
                ], true)}
                {selectField('Blood Group', 'blood_group', BLOOD_GROUPS.map(b => ({ value: b, label: b })))}
                {inputField('Birth Place', 'birth_place')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                {inputField('Nationality', 'nationality')}
                {inputField('Religion', 'religion')}
                {inputField('Phone', 'phone')}
                {inputField('Email', 'email', 'email')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                {selectField('Student Type', 'student_type', types.map(t => ({ value: t.id, label: t.name })))}
                {selectField('Batch', 'batch', batches.map(b => ({ value: b.id, label: b.name })))}
                {selectField('Group', 'group', groups.map(g => ({ value: g.id, label: g.name })))}
                {selectField('Caste', 'caste_setting', castes.map(c => ({ value: c.id, label: c.name })))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                <ToggleRow checked={!!form.is_scholarship} onChange={v => setField('is_scholarship', v)}
                  title="🎓 Scholarship" sub="Gets a fee concession" />
                <ToggleRow checked={!!form.is_bus_holder}
                  onChange={v => {
                    setField('is_bus_holder', v);
                    if (!v) setForm(f => ({ ...f, transport_route: 0, transport_stop: 0, transport_vehicle: 0 }));
                  }}
                  title="🚌 Bus Holder" sub="Uses the school transport" />
                <ToggleRow checked={!!form.is_hosteler} onChange={v => setField('is_hosteler', v)}
                  title="🏠 Hosteler" sub="Lives in the school hostel" />
              </div>
              {form.is_scholarship && (
                <div className="w-40 mt-3">{inputField('Scholarship %', 'scholarship_percent', 'number')}</div>
              )}

              {form.is_bus_holder && (
                <div className="mt-3 p-3 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100">
                  <GroupLabel emoji="🚌">Transport</GroupLabel>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                    {fieldShell('Route', 'transport_route', true,
                      <SearchableSelect className={inp} value={form.transport_route || 0}
                        onChange={val => setRoute(val || 0)}
                        options={[{ value: 0, label: 'Select route' },
                          ...routes.map(r => ({
                            value: r.id,
                            label: `${r.name}${Number(r.fare_amount) ? ` — Rs. ${Number(r.fare_amount).toLocaleString()}` : ''}`,
                          }))]} />)}
                    {fieldShell('Pickup Point', 'transport_stop', false,
                      <SearchableSelect className={`${inp} ${form.transport_route ? '' : 'opacity-50'}`}
                        value={form.transport_stop || 0}
                        onChange={val => setField('transport_stop', val || 0)}
                        options={[{ value: 0, label: form.transport_route ? 'Whole route (no pickup point)' : 'Pick a route first' },
                          ...routeStops.map(s => ({
                            value: s.id,
                            label: Number(s.fare_from_start)
                              ? `${s.name} — Rs. ${Number(s.fare_from_start).toLocaleString()}`
                              : s.name,
                          }))]} />)}
                    {fieldShell('Bus', 'transport_vehicle', false,
                      <SearchableSelect className={`${inp} ${form.transport_route ? '' : 'opacity-50'}`}
                        value={form.transport_vehicle || 0}
                        onChange={val => setField('transport_vehicle', val || 0)}
                        options={[{ value: 0, label: 'Not assigned yet' },
                          ...activeVehicles.map(v => ({
                            value: v.id,
                            label: `${v.vehicle_no} — ${v.model} (${v.capacity} seats)`,
                          }))]} />)}
                  </div>
                  {form.transport_vehicle > 0 && busFull && (
                    <p className="text-[11px] text-amber-600 font-semibold mt-2">
                      ⚠️ {selectedBus?.vehicle_no} already has {seatsOnBus} of {selectedBus?.capacity} seats taken this session.
                      The seat is confirmed on the Transport screen.
                    </p>
                  )}
                  {selectedFare > 0 && (
                    <p className="text-xs font-bold text-sky-700 mt-3">
                      💵 Fare for this pickup point: Rs. {selectedFare.toLocaleString()} / month
                    </p>
                  )}
                  {!routeStops.length && form.transport_route > 0 && (
                    <p className="text-[11px] text-amber-600 font-semibold mt-2">
                      ⚠️ This route has no pickup points yet — the whole-route fare will apply.
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 mt-3 pt-3 border-t border-sky-100">
                    Seat number and effective dates are set on <b>Transport → Student Allocation</b>,
                    which is where the fare is billed from.
                  </p>
                </div>
              )}

              {form.is_hosteler && (
                <div className="mt-3 p-3 rounded-2xl bg-gradient-to-br from-violet-50/80 to-indigo-50/50 border border-violet-100">
                  <GroupLabel emoji="🏠">Hostel</GroupLabel>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                    {fieldShell('Hostel', 'hostel_building', false,
                      <SearchableSelect className={inp} value={form.hostel_building || 0}
                        onChange={val => setHostelBuilding(val || 0)}
                        options={[{ value: 0, label: 'Select hostel' },
                          ...hostelBuildings.map(b => ({ value: b.id, label: `${b.name} (${b.type})` }))]} />)}
                    {fieldShell('Room', 'hostel_room', false,
                      <SearchableSelect className={`${inp} ${form.hostel_building ? '' : 'opacity-50'}`}
                        value={form.hostel_room || 0} onChange={val => setHostelRoom(val || 0)}
                        options={[{ value: 0, label: form.hostel_building ? 'Select room' : 'Pick a hostel first' },
                          ...(form.hostel_building
                            ? hostelRooms
                              .filter(r => r.building === form.hostel_building)
                              .sort((a, b) => a.room_no.localeCompare(b.room_no))
                              .map(r => ({ value: r.id, label: `${r.room_no} (${r.room_type})` }))
                            : [])]} />)}
                    {fieldShell('Bed', 'hostel_bed', false,
                      <SearchableSelect className={`${inp} ${form.hostel_room ? '' : 'opacity-50'}`}
                        value={form.hostel_bed || 0} onChange={val => setField('hostel_bed', val || 0)}
                        options={[{ value: 0, label: form.hostel_room ? 'Select bed' : 'Pick a room first' },
                          ...(form.hostel_room
                            ? hostelBeds
                              .filter(b => b.room === form.hostel_room)
                              .map(b => ({
                                value: b.id,
                                // Name the rival where a bed is held, so a clash is
                                // obvious in the list and not only after picking it.
                                label: takenBedIds.has(b.id)
                                  ? `${b.bed_no} — taken by ${bedOccupants[b.id]?.student_name || 'someone'}`
                                  : b.id === editId && bedOccupants[b.id]?.student_id === editId
                                    ? `${b.bed_no} — yours`
                                    : b.bed_no,
                              }))
                            : [])]} />)}
                  </div>
                  {form.hostel_bed > 0 && takenBedIds.has(form.hostel_bed) && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-2">
                      ⛔ {bedLabel(form.hostel_bed)} is already held by {bedOwner(form.hostel_bed)} this session.
                      Pick a free one, or release it from the Hostel screen.
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 mt-3 pt-3 border-t border-violet-100">
                    Move-in date, deposit and the monthly charges are set on <b>Hostel → Student Allocation</b>,
                    which is where they are billed from.
                  </p>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'family' && (
          <>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="👨">Father</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {inputField('Father Name', 'father_name')}
                {inputField('Father Occupation', 'father_occupation')}
                {inputField('Father Phone', 'father_phone')}
              </div>
            </div>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="👩">Mother</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {inputField('Mother Name', 'mother_name')}
                {inputField('Mother Occupation', 'mother_occupation')}
                {inputField('Mother Phone', 'mother_phone')}
              </div>
            </div>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🛡️">Guardian</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {inputField('Guardian Name', 'guardian_name')}
                {selectField('Guardian Relation', 'guardian_relation_setting',
                  gRelations.map(r => ({ value: r.id, label: r.name })))}
                {inputField('Guardian Phone', 'guardian_phone')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                {selectField('Guardian Group', 'guardian_group', gGroups.map(g => ({ value: g.id, label: g.name })))}
                {inputField('Annual Income', 'annual_income', 'number')}
              </div>
            </div>
          </>
        )}

        {tab === 'academic' && (
          <>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🏫">Class &amp; Section</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                {selectField('Academic Year', 'academic_year',
                  years.map(y => ({ value: y.id, label: y.name + (y.is_current ? ' (Current)' : '') })), true)}
                {selectField('Class', 'current_class',
                  allClasses.map(c => ({ value: c.id, label: c.name })), true)}
                {selectField('Section', 'section',
                  filteredSections.map(s => ({ value: s.id, label: s.name })))}
              </div>
            </div>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🏷️">Student Categories</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                {selectField('Student Type', 'student_type', types.map(t => ({ value: t.id, label: t.name })))}
                {selectField('Subtype', 'subtype', subtypes.map(s => ({ value: s.id, label: s.name })))}
                {selectField('Batch', 'batch', batches.map(b => ({ value: b.id, label: b.name })))}
                {selectField('Group', 'group', groups.map(g => ({ value: g.id, label: g.name })))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                {selectField('Hobby', 'hobby', hobbies.map(h => ({ value: h.id, label: h.name })))}
                {selectField('Caste', 'caste_setting', castes.map(c => ({ value: c.id, label: c.name })))}
              </div>
            </div>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="📜">Previous School</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                {inputField('Previous School', 'previous_school')}
                {inputField('TC No', 'tc_no')}
              </div>
            </div>
          </>
        )}

        {tab === 'address' && (
          <>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🗺️">Permanent Address</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                {selectField('Province', 'perm_province', PROVINCES)}
                {inputField('District', 'perm_district')}
                {inputField('Municipality', 'perm_municipality')}
                {inputField('Ward No', 'perm_ward_no')}
              </div>
              <div className="mt-3">
                <Field label="Local Address">
                  <textarea rows={2} className={inp} value={form.address || ''}
                    onChange={e => setField('address', e.target.value)} placeholder="Full local address" />
                </Field>
              </div>
            </div>
            <div className={SOFT_CARD}>
              <GroupLabel emoji="📄">Documents</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                {fileField('📷 Photo', 'image/*')}
                {fileField('🪪 Citizenship')}
                {fileField('🎂 Birth Certificate')}
              </div>
            </div>
          </>
        )}

        <div className={SOFT_CARD}>
          <GroupLabel emoji="⚙️">Status</GroupLabel>
          <div className="mt-3">
            <ToggleRow checked={!!form.is_active} onChange={v => setField('is_active', v)}
              title="Active Student" sub="Shows up on the class roll" />
          </div>
        </div>
      </div>

      {/* Save bar repeated at the foot so the button is reachable without
          scrolling back up on a long session - the page grows as more fields
          are revealed. */}
      <div className="sticky bottom-0 z-10 -mx-4 px-4 py-3 bg-gradient-to-t from-slate-50 via-slate-50/95 to-transparent">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[11px] text-slate-400">
            {Object.values(errors).filter(Boolean).length > 0
              ? <>⚠️ {Object.values(errors).filter(Boolean).length} field(s) need attention</>
              : '✓ Ready to save'}
          </p>
          <div className="flex gap-2">
            <button onClick={() => navigate('/students')}
              className="px-4 py-2 text-sm font-semibold text-slate-500 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">
              Cancel
            </button>
            <button onClick={handleSubmit} disabled={saving}
              className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all disabled:opacity-50`}>
              {saving ? 'Saving…' : editMode ? '✓ Update Student' : '✓ Create Student'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
