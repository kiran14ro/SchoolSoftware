import { apiError } from '../utils/apiError';
import { useEffect, useState } from 'react';
import api from '../api/client';
import { transportApi } from '../api';
import type { Vehicle, Driver, Route, Stop, Trip, FuelLog, PaginatedResponse } from '../types';
import toast from 'react-hot-toast';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  inputCls, themeInputCls, THEMES, Theme, PageHeader, StatCard, TabCards, NoticeBar,
  SearchInput, Chips, Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, StatusPill,
  Badge, Money, AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Tab = 'vehicles' | 'drivers' | 'routesStops' | 'tripsFuel';

const TABS = [
  { key: 'vehicles', label: 'Vehicles', desc: 'Fleet vehicles & documents', emoji: '🚌' },
  { key: 'drivers', label: 'Drivers', desc: 'Driver profiles & licenses', emoji: '🧑‍✈️' },
  { key: 'routesStops', label: 'Routes & Stops', desc: 'Routes, stops & fare setup', emoji: '🛣️' },
  { key: 'tripsFuel', label: 'Trips & Fuel', desc: 'Trip board & fuel records', emoji: '🚍' },
] as const;

// Student allocations live on their own screen now - a seat needs a fare preview
// and an effective date, which does not fit a tab on a fleet page.
const SUB_TABS = [
  { key: 'trips', label: 'Trips', desc: 'Scheduled & completed trips', emoji: '🚍' },
  { key: 'fuel', label: 'Fuel Logs', desc: 'Vehicle fuel & spend records', emoji: '⛽' },
] as const;

// The model stores Scheduled / InProgress / Completed / Cancelled. Older rows
// were written in snake_case, so lookups are case- and separator-insensitive
// while writes always use the canonical values the API accepts.
const TRIP_STATUS: Record<string, { cls: string; emoji: string; label: string }> = {
  scheduled: { cls: 'bg-sky-50 text-sky-700', emoji: '🗓️', label: 'Scheduled' },
  inprogress: { cls: 'bg-amber-50 text-amber-700', emoji: '🚦', label: 'In Progress' },
  completed: { cls: 'bg-emerald-50 text-emerald-700', emoji: '✅', label: 'Completed' },
  cancelled: { cls: 'bg-rose-50 text-rose-600', emoji: '🚫', label: 'Cancelled' },
};
const tripKey = (status?: string) =>
  (status || 'Scheduled').toLowerCase().replace(/[\s_-]/g, '');
const TRIP_STATUS_OPTIONS = [
  { value: 'Scheduled', label: '🗓️ Scheduled' },
  { value: 'InProgress', label: '🚦 In Progress' },
  { value: 'Completed', label: '✅ Completed' },
  { value: 'Cancelled', label: '🚫 Cancelled' },
];

/** Everything in this page is a small master list — read it all so client-side
 *  search and pagination never silently drop rows past the API's default 50. */
const LIST = { page_size: 1000 };

/** Rows per table page. Ten keeps a transport table readable without scrolling
 *  and matches the short lists these tabs normally hold. */
const PAGE_SIZE = 10;

/** One page of numbers, with the ends trimmed so the control stays narrow when
 *  there are many pages. Returns null when everything already fits. */
const pageNumbers = (current: number, total: number): (number | '…')[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | '…')[] = [1];
  const from = Math.max(2, current - 1);
  const to = Math.min(total - 1, current + 1);
  if (from > 2) out.push('…');
  for (let i = from; i <= to; i++) out.push(i);
  if (to < total - 1) out.push('…');
  out.push(total);
  return out;
};

const Pagination = ({ page, total, count, onChange }: {
  page: number; total: number; count: number; onChange: (p: number) => void;
}) => {
  if (count <= PAGE_SIZE) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, count);
  const btn = 'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50/60">
      <span className="text-[11px] text-slate-500">
        Showing <b className="text-slate-700">{from}–{to}</b> of <b className="text-slate-700">{count}</b>
      </span>
      <div className="flex items-center gap-1">
        <button disabled={page <= 1} onClick={() => onChange(page - 1)}
          className={`${btn} border-slate-200 text-slate-600 hover:bg-sky-50 hover:border-sky-200 disabled:opacity-40 disabled:cursor-not-allowed`}>← Prev</button>
        {pageNumbers(page, total).map((n, i) => n === '…'
          ? <span key={`g${i}`} className="px-1 text-[11px] text-slate-400">…</span>
          : <button key={n} onClick={() => onChange(n)}
            className={`${btn} ${n === page
              ? 'bg-sky-500 border-sky-500 text-white shadow-sm'
              : 'border-slate-200 text-slate-600 hover:bg-sky-50 hover:border-sky-200'}`}>{n}</button>)}
        <button disabled={page >= total} onClick={() => onChange(page + 1)}
          className={`${btn} border-slate-200 text-slate-600 hover:bg-sky-50 hover:border-sky-200 disabled:opacity-40 disabled:cursor-not-allowed`}>Next →</button>
      </div>
    </div>
  );
};

const VEHICLE_TYPES = ['Bus', 'Van', 'MiniBus', 'Car', 'Other'];
const EMPTY_VEHICLE = { vehicle_no: '', model: '', capacity: 0, vehicle_type: 'Bus', color: '', engine_no: '', chassis_no: '', insurance_expiry: '', fitness_expiry: '', tax_token_expiry: '', is_active: true, remarks: '' };
const EMPTY_DRIVER = { name: '', license_no: '', phone: '', alternate_phone: '', address: '', license_expiry: '', joining_date: '', salary: 0, is_active: true };
const EMPTY_ROUTE = { name: '', start_point: '', end_point: '', distance_km: 0, fare_amount: 0, duration_minutes: 0, is_active: true };
// distance_km is what distance-based fare slabs match against, so it has to be
// enterable on the stop itself rather than only on the route.
const EMPTY_STOP = { route: 0, name: '', order: 0, arrival_time: '', fare_from_start: 0, distance_km: 0 };
const EMPTY_TRIP = { route: 0, vehicle: 0, driver: 0, trip_date: '', departure_time: '', arrival_time: '', status: 'Scheduled', notes: '' };
// total_amount is a required model field; it is derived from litres × rate.
const EMPTY_FUEL = { vehicle: 0, date: '', quantity_liters: 0, rate_per_liter: 0, total_amount: 0, fuel_type: 'Diesel', station: '', odometer_reading: 0, remarks: '' };

export default function TransportPage() {
  const [tab, setTab] = useState<Tab>('vehicles');

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
    const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
    const [loading, setLoading] = useState(true);

  const [subTab, setSubTab] = useState<'trips' | 'fuel'>('trips');

  /** One page number per tab, so switching back does not land on a page that is
   *  now empty. Kept as a record rather than a single number because each tab
   *  holds a different list. */
  const [pages, setPages] = useState<Record<string, number>>({});

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [modalType, setModalType] = useState<'route' | 'stop'>('route');

  const [toastMsg, setToastMsg] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; name: string; type: string } | null>(null);

  /* filters */
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [routeFilter, setRouteFilter] = useState('all');
  const [fuelFilter, setFuelFilter] = useState('all');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ message, type });
    setTimeout(() => setToastMsg(null), 3000);
  };

  const fetchAll = () => Promise.all([
    transportApi.vehicles.list(LIST).then(r => setVehicles(r.data.results || [])),
    transportApi.drivers.list(LIST).then(r => setDrivers(r.data.results || [])),
    transportApi.routes.list(LIST).then(r => setRoutes(r.data.results || [])),
    transportApi.stops.list(LIST).then(r => setStops(r.data.results || [])),
    transportApi.trips.list(LIST).then(r => setTrips(r.data.results || [])),
    transportApi.fuelLogs.list(LIST).then(r => setFuelLogs(r.data.results || [])),
  ].map(p => p.catch(() => toast.error('Could not load part of the transport data — check the API.'))));

  useEffect(() => {
    setLoading(true);
    fetchAll().finally(() => setLoading(false));
  }, []);

  // A new search or filter is a new question, so it starts from the first page
  // rather than from wherever the previous list happened to stop.
  useEffect(() => { setPages({}); }, [search, statusFilter, routeFilter, fuelFilter]);

  /** Page-number setter for the active list, plus the slice every table renders. */
  const paginate = (key: string, rows: any[]) => {
    const total = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    // A filter that shrinks the list can strand the view on a page past the end,
    // so the number is clamped to whatever the list now supports.
    const page = Math.min(pages[key] || 1, total);
    const view = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return {
      view,
      total,
      pager: <Pagination page={page} total={total} count={rows.length}
        onChange={p => setPages(m => ({ ...m, [key]: p }))} />,
    };
  };

  const changeTab = (key: string) => {
    setTab(key as Tab);
    setSearch(''); setStatusFilter('all'); setRouteFilter('all'); setFuelFilter('all');
  };

  const changeSubTab = (key: string) => {
    setSubTab(key as 'trips' | 'fuel');
    setSearch(''); setStatusFilter('all'); setFuelFilter('all');
  };

  const openCreate = (type?: string) => {
    setEditing(null);
    if (tab === 'vehicles') setForm({ ...EMPTY_VEHICLE });
    else if (tab === 'drivers') setForm({ ...EMPTY_DRIVER });
    else if (tab === 'routesStops') {
      if (type === 'stop' || modalType === 'stop') {
        setForm({ ...EMPTY_STOP, route: routes[0]?.id || 0 });
      } else {
        setForm({ ...EMPTY_ROUTE });
      }
    } else {
      if (subTab === 'trips') setForm({ ...EMPTY_TRIP });
      else setForm({ ...EMPTY_FUEL });
    }
    setShowModal(true);
  };

  const openEdit = (item: any, type?: string) => {
    setEditing(item);
    if (tab === 'vehicles') setForm({ ...item });
    else if (tab === 'drivers') setForm({ ...item });
    else if (tab === 'routesStops') {
      if (type === 'stop') {
        setForm({ route: item.route, name: item.name, order: item.order, arrival_time: item.arrival_time || '', fare_from_start: item.fare_from_start, distance_km: item.distance_km || 0 });
        setModalType('stop');
      } else {
        setForm({ name: item.name, start_point: item.start_point, end_point: item.end_point, distance_km: item.distance_km, fare_amount: item.fare_amount, duration_minutes: item.duration_minutes, is_active: item.is_active });
        setModalType('route');
      }
    } else {
      setForm({ ...item });
    }
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (tab === 'vehicles') {
      if (!form.vehicle_no?.trim()) { toast.error('Vehicle number is required'); return; }
      if (!form.vehicle_type) { toast.error('Vehicle type is required'); return; }
      if (!Number(form.capacity) || Number(form.capacity) <= 0) { toast.error('Capacity must be greater than 0'); return; }
    } else if (tab === 'drivers') {
      if (!form.name?.trim()) { toast.error('Name is required'); return; }
      if (!form.license_no?.trim()) { toast.error('License number is required'); return; }
      if (!form.phone?.trim()) { toast.error('Phone is required'); return; }
    } else if (tab === 'routesStops') {
      if (modalType === 'route') {
        if (!form.name?.trim()) { toast.error('Name is required'); return; }
        if (!form.start_point?.trim()) { toast.error('Start point is required'); return; }
        if (!form.end_point?.trim()) { toast.error('End point is required'); return; }
      } else {
        if (!form.name?.trim()) { toast.error('Name is required'); return; }
        if (!form.route) { toast.error('Route is required'); return; }
      }
    } else {
      if (subTab === 'trips') {
        if (!form.route) { toast.error('Route is required'); return; }
        if (!form.vehicle) { toast.error('Vehicle is required'); return; }
        if (!form.trip_date) { toast.error('Trip date is required'); return; }
        if (!form.departure_time) { toast.error('Departure time is required'); return; }
      } else {
        if (!form.vehicle) { toast.error('Vehicle is required'); return; }
        if (!form.date) { toast.error('Date is required'); return; }
        if (!form.quantity_liters || form.quantity_liters <= 0) { toast.error('Quantity must be greater than 0'); return; }
        if (!form.rate_per_liter || form.rate_per_liter <= 0) { toast.error('Rate must be greater than 0'); return; }
      }
    }
    // total_amount is required by the model and must agree with the litres and
    // rate entered on this form — never let a stale or zero value through.
    const payload = tab === 'tripsFuel' && subTab === 'fuel'
      ? { ...form, total_amount: Number(form.quantity_liters) * Number(form.rate_per_liter) }
      : tab === 'tripsFuel' && subTab === 'trips'
        ? { ...form, status: TRIP_STATUS_OPTIONS.find(o => tripKey(o.value) === tripKey(form.status))?.value || 'Scheduled' }
        : form;
    try {
      if (tab === 'vehicles') {
        if (editing) await transportApi.vehicles.update(editing.id, form);
        else await transportApi.vehicles.create(form);
        await transportApi.vehicles.list(LIST).then(r => setVehicles(r.data.results || []));
        showToast(`Vehicle ${editing ? 'updated' : 'created' }!`);
      } else if (tab === 'drivers') {
        if (editing) await transportApi.drivers.update(editing.id, form);
        else await transportApi.drivers.create(form);
        await transportApi.drivers.list(LIST).then(r => setDrivers(r.data.results || []));
        showToast(`Driver ${editing ? 'updated' : 'created' }!`);
      } else if (tab === 'routesStops') {
        if (modalType === 'route') {
          if (editing) await transportApi.routes.update(editing.id, form);
          else await transportApi.routes.create(form);
          await transportApi.routes.list(LIST).then(r => setRoutes(r.data.results || []));
          showToast(`Route ${editing ? 'updated' : 'created' }!`);
        } else {
          if (editing) await transportApi.stops.update(editing.id, form);
          else await transportApi.stops.create(form);
          await transportApi.stops.list(LIST).then(r => setStops(r.data.results || []));
          showToast(`Stop ${editing ? 'updated' : 'created' }!`);
        }
      } else {
        if (subTab === 'trips') {
          if (editing) await transportApi.trips.update(editing.id, payload);
          else await transportApi.trips.create(payload);
          await transportApi.trips.list(LIST).then(r => setTrips(r.data.results || []));
          showToast(`Trip ${editing ? 'updated' : 'created' }!`);
        } else {
          if (editing) await transportApi.fuelLogs.update(editing.id, payload);
          else await transportApi.fuelLogs.create(payload);
          await transportApi.fuelLogs.list(LIST).then(r => setFuelLogs(r.data.results || []));
          showToast(`Fuel log ${editing ? 'updated' : 'created' }!`);
        }
      }
      setShowModal(false);
    } catch (err: any) {
      showToast(apiError(err, 'Error saving'), 'error');
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      const { id, type } = confirmDelete;
      if (type === 'vehicle') { await transportApi.vehicles.delete(id); await transportApi.vehicles.list(LIST).then(r => setVehicles(r.data.results || [])); }
      else if (type === 'driver') { await transportApi.drivers.delete(id); await transportApi.drivers.list(LIST).then(r => setDrivers(r.data.results || [])); }
      else if (type === 'route') { await transportApi.routes.delete(id); await transportApi.routes.list(LIST).then(r => setRoutes(r.data.results || [])); }
      else if (type === 'stop') { await transportApi.stops.delete(id); await transportApi.stops.list(LIST).then(r => setStops(r.data.results || [])); }
      else if (type === 'trip') { await transportApi.trips.delete(id); await transportApi.trips.list(LIST).then(r => setTrips(r.data.results || [])); }
            else if (type === 'fuel') { await transportApi.fuelLogs.delete(id); await transportApi.fuelLogs.list(LIST).then(r => setFuelLogs(r.data.results || [])); }
      showToast('Deleted!');
    } catch (err: any) { showToast(err?.response?.data?.detail || 'Error deleting', 'error'); }
    setConfirmDelete(null);
  };

  const setField = (key: string, val: any) => setForm((f: any) => ({ ...f, [key]: val }));

  const q = search.trim().toLowerCase();

  // Display fallbacks keep the tables readable even if the API has not yet
  // been restarted with the computed-name serializer fields.
  const routeName = (id: any) => routes.find(r => r.id === id)?.name || '';
  const vehicleNo = (id: any) => vehicles.find(v => v.id === id)?.vehicle_no || '';
  const driverName = (id: any) => drivers.find(d => d.id === id)?.name || '';

  const statusChips = (countActive: number, countInactive: number) => ([
    { key: 'all', label: '🌈 All', count: countActive + countInactive },
    { key: 'active', label: '💚 Active', count: countActive },
    { key: 'inactive', label: '🛌 Inactive', count: countInactive },
  ]);

  /* ============================ VEHICLES ============================ */

  const vehiclesSection = () => {
    const rows = vehicles.filter(v => {
      if (statusFilter === 'active' && !v.is_active) return false;
      if (statusFilter === 'inactive' && v.is_active) return false;
      if (!q) return true;
      return `${v.vehicle_no} ${v.model} ${v.vehicle_type} ${v.color} ${v.engine_no} ${v.chassis_no}`.toLowerCase().includes(q);
    });
    const active = vehicles.filter(v => v.is_active).length;
    const { view, pager } = paginate('vehicles', rows);

    return (
      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji="🚌" title="Fleet Vehicles" sub={`${active} active of ${vehicles.length} vehicles`}
          right={<AddButton theme={theme} onClick={() => openCreate()} label="Add Vehicle" />} />

        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search number, model, type…" />
          <Chips theme={theme} value={statusFilter} onChange={setStatusFilter}
            items={statusChips(active, vehicles.length - active)} />
        </div>

        <Panel>
          {loading ? <LoadingState theme={theme} label="Revving up the fleet…" />
            : !vehicles.length ? <EmptyState theme={theme} emoji="🚌" title="No vehicles yet"
                hint="Add your school bus, van or jeep to start building the fleet."
                actionLabel="Add Vehicle" onAction={() => openCreate()} />
              : !rows.length ? <EmptyState theme={theme} emoji="🔍" title="No matching vehicles"
                  hint="Try another search term or switch back to all vehicles." />
                : <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fleet Vehicles</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Vehicle</Th><Th>Model</Th><Th>Type</Th><Th>Capacity</Th>
                        <Th className="hidden xl:table-cell">Color</Th>
                        <Th className="hidden xl:table-cell">Insurance</Th>
                        <Th className="hidden 2xl:table-cell">Fitness</Th>
                        <Th>Status</Th><Th align="right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.map(v => (
                        <Tr key={v.id} theme={theme}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🚌</span>
                              <span className="font-mono text-[11px] font-bold px-2 py-0.5 bg-slate-100 rounded-md text-slate-700">{v.vehicle_no}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600 truncate max-w-[150px]">{v.model || '—'}</td>
                          <td className="px-3 py-2.5"><Badge tone="sky">{v.vehicle_type || '—'}</Badge></td>
                          <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1 text-xs font-bold text-sky-600">👥 {v.capacity ?? 0}</span></td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{v.color || '—'}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{v.insurance_expiry?.slice(0, 10) || '—'}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden 2xl:table-cell">{v.fitness_expiry?.slice(0, 10) || '—'}</td>
                          <td className="px-3 py-2.5"><StatusPill active={v.is_active} /></td>
                          <td className="px-3 py-2.5">
                            <RowActions onEdit={() => openEdit(v)}
                              onDelete={() => setConfirmDelete({ id: v.id, name: v.vehicle_no, type: 'vehicle' })} />
                          </td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>}
          {pager}
        </Panel>
      </div>
    );
  };

  /* ============================= DRIVERS ============================= */

  const driversSection = () => {
    const rows = drivers.filter(d => {
      if (statusFilter === 'active' && !d.is_active) return false;
      if (statusFilter === 'inactive' && d.is_active) return false;
      if (!q) return true;
      return `${d.name} ${d.license_no} ${d.phone} ${d.address || ''}`.toLowerCase().includes(q);
    });
    const active = drivers.filter(d => d.is_active).length;
    const { view, pager } = paginate('drivers', rows);

    return (
      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji="🧑‍✈️" title="Drivers" sub={`${active} active of ${drivers.length} drivers behind the wheel`}
          right={<AddButton theme={theme} onClick={() => openCreate()} label="Add Driver" />} />

        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name, license, phone…" />
          <Chips theme={theme} value={statusFilter} onChange={setStatusFilter}
            items={statusChips(active, drivers.length - active)} />
        </div>

        <Panel>
          {loading ? <LoadingState theme={theme} label="Calling the drivers in…" />
            : !drivers.length ? <EmptyState theme={theme} emoji="🧑‍✈️" title="No drivers yet"
                hint="Add a driver with a valid license to start assigning trips."
                actionLabel="Add Driver" onAction={() => openCreate()} />
              : !rows.length ? <EmptyState theme={theme} emoji="🔍" title="No matching drivers"
                  hint="Try another search term or switch back to all drivers." />
                : <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fleet Vehicles</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Driver</Th><Th>License</Th><Th>Phone</Th>
                        <Th className="hidden xl:table-cell">Address</Th>
                        <Th className="hidden xl:table-cell">License Expiry</Th>
                        <Th>Salary</Th><Th>Status</Th><Th align="right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.map(d => (
                        <Tr key={d.id} theme={theme}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-sm shrink-0">🧑‍✈️</span>
                              <span className="font-bold text-slate-700 truncate">{d.name}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{d.license_no || '—'}</span></td>
                          <td className="px-3 py-2.5 text-xs text-slate-600">📞 {d.phone || '—'}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[180px] hidden xl:table-cell">{d.address || '—'}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{d.license_expiry?.slice(0, 10) || '—'}</td>
                          <td className="px-3 py-2.5"><Money value={d.salary} tone="amber" strong /></td>
                          <td className="px-3 py-2.5"><StatusPill active={d.is_active} /></td>
                          <td className="px-3 py-2.5">
                            <RowActions onEdit={() => openEdit(d)}
                              onDelete={() => setConfirmDelete({ id: d.id, name: d.name, type: 'driver' })} />
                          </td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>}
          {pager}
        </Panel>
      </div>
    );
  };

  /* ========================= ROUTES & STOPS ========================= */

  const routesStopsSection = () => {
    const routeRows = routes.filter(r => {
      if (statusFilter === 'active' && !r.is_active) return false;
      if (statusFilter === 'inactive' && r.is_active) return false;
      if (!q) return true;
      return `${r.name} ${r.start_point} ${r.end_point}`.toLowerCase().includes(q);
    });
    const stopRows = stops.filter(s => {
      if (routeFilter !== 'all' && String(s.route) !== routeFilter) return false;
      if (!q) return true;
      return `${s.name} ${s.route_name || routeName(s.route)} ${s.arrival_time || ''}`.toLowerCase().includes(q);
    });
    const active = routes.filter(r => r.is_active).length;
    const routePage = paginate('routes', routeRows);
    const stopPage = paginate('stops', stopRows);

    return (
      <div className="animate-fadeIn space-y-3.5">
        <SectionTitle emoji="🛣️" title="Routes" sub={`${routes.length} routes · ${stops.length} stops mapped`}
          right={<AddButton theme={theme} onClick={() => { setModalType('route'); openCreate(); }} label="Add Route" />} />

        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput value={search} onChange={setSearch} placeholder="Search route or stop name…" />
          <Chips theme={theme} value={statusFilter} onChange={setStatusFilter}
            items={statusChips(active, routes.length - active)} />
        </div>

        <Panel>
          {loading ? <LoadingState theme={theme} label="Mapping the routes…" />
            : !routes.length ? <EmptyState theme={theme} emoji="🛣️" title="No routes yet"
                hint="Create a route with its start and end point — stops and fares come next."
                actionLabel="Add Route" onAction={() => { setModalType('route'); openCreate(); }} />
              : !routeRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matching routes"
                  hint="Try another search term or switch back to all routes." />
                : <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fleet Vehicles</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Route</Th><Th>Start → End</Th><Th>Distance</Th><Th>Fare</Th>
                        <Th className="hidden xl:table-cell">Duration</Th>
                        <Th>Status</Th><Th align="right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {routePage.view.map(r => (
                        <Tr key={r.id} theme={theme}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-100 to-sky-100 flex items-center justify-center text-sm shrink-0">🛣️</span>
                              <span className="font-bold text-slate-700 truncate">{r.name}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-600 truncate max-w-[220px]">🟢 {r.start_point || '—'} → 🔴 {r.end_point || '—'}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-600">📍 {r.distance_km ?? 0} km</td>
                          <td className="px-3 py-2.5"><Money value={r.fare_amount} tone="emerald" strong /></td>
                          <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">⏱ {r.duration_minutes ?? 0} min</td>
                          <td className="px-3 py-2.5"><StatusPill active={r.is_active} /></td>
                          <td className="px-3 py-2.5">
                            <RowActions
                              extra={
                                <button title="Add stop on this route"
                                  onClick={() => { setModalType('stop'); setForm({ ...EMPTY_STOP, route: r.id }); setEditing(null); setShowModal(true); }}
                                  className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">＋ Stop</button>
                              }
                              onEdit={() => { setModalType('route'); openEdit(r); }}
                              onDelete={() => setConfirmDelete({ id: r.id, name: r.name, type: 'route' })} />
                          </td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>}
          {routePage.pager}
        </Panel>

        <div className="pt-1">
          <SectionTitle emoji="📍" title="Stops" sub={`${stops.length} pickup points across all routes`}
            right={<AddButton theme={theme} onClick={() => { setModalType('stop'); setForm({ ...EMPTY_STOP, route: routes[0]?.id || 0 }); setEditing(null); setShowModal(true); }} label="Add Stop" />} />

          {routes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <Chips theme={theme} value={routeFilter} onChange={setRouteFilter}
                items={[{ key: 'all', label: '🌈 All stops', count: stops.length },
                  ...routes.map(r => ({ key: String(r.id), label: `🛣️ ${r.name}`, count: stops.filter(s => s.route === r.id).length }))]} />
            </div>
          )}

          <div className="pt-2.5">
            <Panel>
              {loading ? <LoadingState theme={theme} label="Finding the stops…" />
                : !stops.length ? <EmptyState theme={theme} emoji="📍" title="No stops yet"
                    hint="Stops are the pickup points students board from — add one per route."
                    actionLabel="Add Stop" onAction={() => { setModalType('stop'); setForm({ ...EMPTY_STOP, route: routes[0]?.id || 0 }); setEditing(null); setShowModal(true); }} />
                  : !stopRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matching stops"
                      hint="Try another search term or pick a different route." />
                    : <div className="overflow-x-auto">
                      <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fleet Vehicles</caption>
                        <thead className="border-b border-slate-100 bg-slate-50/60">
                          <tr>
                            <Th>Route</Th><Th>Stop</Th>
                            <Th className="hidden xl:table-cell">Arrival Time</Th>
                            <Th>Fare From Start</Th><Th align="right">Actions</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {stopPage.view.map(s => (
                            <Tr key={s.id} theme={theme}>
                              <td className="px-3 py-2.5"><Badge tone="violet">{s.route_name || routeName(s.route) || `#${s.route}`}</Badge></td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm">📍</span>
                                  <span className="font-bold text-slate-700">{s.name}</span>
                                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 rounded-md px-1.5 py-0.5">#{s.order}</span>
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">🕒 {s.arrival_time || '—'}</td>
                              <td className="px-3 py-2.5"><Money value={s.fare_from_start} tone="emerald" strong /></td>
                              <td className="px-3 py-2.5">
                                <RowActions onEdit={() => { setModalType('stop'); openEdit(s, 'stop'); }}
                                  onDelete={() => setConfirmDelete({ id: s.id, name: s.name, type: 'stop' })} />
                              </td>
                            </Tr>
                          ))}
                        </tbody>
                      </table>
                    </div>}
              {stopPage.pager}
            </Panel>
          </div>
        </div>
      </div>
    );
  };

  /* ========================== TRIPS · FUEL ========================== */

  const tripsFuelSection = () => {
    const tripRows = trips.filter(t => {
      if (statusFilter !== 'all' && tripKey(t.status) !== tripKey(statusFilter)) return false;
      if (!q) return true;
      return `${t.route_name || routeName(t.route)} ${t.vehicle_no || vehicleNo(t.vehicle)} ${t.driver_name || driverName(t.driver)} ${t.trip_date || ''}`.toLowerCase().includes(q);
    });
    const fuelRows = fuelLogs.filter(f => {
      if (fuelFilter !== 'all' && f.fuel_type !== fuelFilter) return false;
      if (!q) return true;
      return `${f.vehicle_no || vehicleNo(f.vehicle)} ${f.fuel_type} ${f.station || ''}`.toLowerCase().includes(q);
    });
    const fuelTypes = Array.from(new Set(fuelLogs.map(f => f.fuel_type).filter(Boolean)));
    const tripPage = paginate('trips', tripRows);
    const fuelPage = paginate('fuel', fuelRows);

    return (
      <div className="animate-fadeIn space-y-3.5">
        <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-3"
          tabs={SUB_TABS.map(t => ({
            ...t, count: t.key === 'trips' ? trips.length : fuelLogs.length,
          }))}
          active={subTab} onChange={changeSubTab} />

        {/* ------------------------------ TRIPS ------------------------------ */}
        {subTab === 'trips' && (
          <div className="space-y-3">
            <SectionTitle emoji="🚍" title="Trips" sub={`${trips.length} trips on the road`}
              right={<AddButton theme={theme} onClick={() => openCreate()} label="Schedule Trip" />} />

            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput value={search} onChange={setSearch} placeholder="Search route, vehicle, driver…" />
              <Chips theme={theme} value={statusFilter} onChange={setStatusFilter} items={[
                { key: 'all', label: '🌈 All', count: trips.length },
                ...TRIP_STATUS_OPTIONS.map(o => ({
                  key: o.value, label: o.label,
                  count: trips.filter(t => tripKey(t.status) === tripKey(o.value)).length,
                })),
              ]} />
            </div>

            <Panel>
              {loading ? <LoadingState theme={theme} label="Checking the trip board…" />
                : !trips.length ? <EmptyState theme={theme} emoji="🚍" title="No trips yet"
                    hint="Schedule a trip by pairing a route with a vehicle and driver."
                    actionLabel="Schedule Trip" onAction={() => openCreate()} />
                  : !tripRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matching trips"
                      hint="Try another search term or pick a different status." />
                    : <div className="overflow-x-auto">
                      <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fleet Vehicles</caption>
                        <thead className="border-b border-slate-100 bg-slate-50/60">
                          <tr>
                            <Th>Date</Th><Th>Route</Th><Th>Vehicle</Th><Th>Driver</Th>
                            <Th className="hidden xl:table-cell">Departure</Th>
                            <Th className="hidden xl:table-cell">Arrival</Th>
                            <Th>Status</Th><Th align="right">Actions</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {tripPage.view.map(t => {
                            const st = TRIP_STATUS[tripKey(t.status)] || TRIP_STATUS.scheduled;
                            return (
                              <Tr key={t.id} theme={theme}>
                                <td className="px-3 py-2.5 text-xs font-bold text-slate-600 whitespace-nowrap">📅 {t.trip_date?.slice(0, 10) || '—'}</td>
                                <td className="px-3 py-2.5 font-bold text-slate-700 truncate max-w-[180px]">{t.route_name || routeName(t.route) || '—'}</td>
                                <td className="px-3 py-2.5 text-xs text-slate-600">🚌 {t.vehicle_no || vehicleNo(t.vehicle) || '—'}</td>
                                <td className="px-3 py-2.5 text-xs text-slate-600">🧑‍✈️ {t.driver_name || driverName(t.driver) || '—'}</td>
                                <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">🕒 {t.departure_time?.slice(0, 5) || '—'}</td>
                                <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">🕓 {t.arrival_time?.slice(0, 5) || '—'}</td>
                                <td className="px-3 py-2.5">
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.cls}`}>
                                    <span>{st.emoji}</span>{st.label}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5">
                                  <RowActions onEdit={() => openEdit(t)}
                                    onDelete={() => setConfirmDelete({ id: t.id, name: `#${t.id}`, type: 'trip' })} />
                                </td>
                              </Tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>}
              {tripPage.pager}
            </Panel>
          </div>
        )}

                {subTab === 'fuel' && (
          <div className="space-y-3">
            <SectionTitle emoji="⛽" title="Fuel Logs" sub={`${fuelLogs.length} refuelling records tracked`}
              right={<AddButton theme={theme} onClick={() => openCreate()} label="Record Fuel" />} />

            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput value={search} onChange={setSearch} placeholder="Search vehicle or station…" />
              <Chips theme={theme} value={fuelFilter} onChange={setFuelFilter} items={[
                { key: 'all', label: '🌈 All', count: fuelLogs.length },
                ...fuelTypes.map(ft => ({ key: ft, label: `⛽ ${ft}`, count: fuelLogs.filter(f => f.fuel_type === ft).length })),
              ]} />
            </div>

            <Panel>
              {loading ? <LoadingState theme={theme} label="Filling up the logs…" />
                : !fuelLogs.length ? <EmptyState theme={theme} emoji="⛽" title="No fuel logs yet"
                    hint="Record each refuelling to track litres, rate and spend per vehicle."
                    actionLabel="Record Fuel" onAction={() => openCreate()} />
                  : !fuelRows.length ? <EmptyState theme={theme} emoji="🔍" title="No matching fuel logs"
                      hint="Try another search term or pick a different fuel type." />
                    : <div className="overflow-x-auto">
                      <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fleet Vehicles</caption>
                        <thead className="border-b border-slate-100 bg-slate-50/60">
                          <tr>
                            <Th>Date</Th><Th>Vehicle</Th><Th>Qty (L)</Th><Th>Rate</Th><Th>Total</Th><Th>Fuel Type</Th>
                            <Th className="hidden xl:table-cell">Station</Th>
                            <Th align="right">Actions</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {fuelPage.view.map(f => (
                            <Tr key={f.id} theme={theme}>
                              <td className="px-3 py-2.5 text-xs font-bold text-slate-600 whitespace-nowrap">📅 {f.date?.slice(0, 10) || '—'}</td>
                              <td className="px-3 py-2.5 font-bold text-slate-700">🚌 {f.vehicle_no || vehicleNo(f.vehicle) || '—'}</td>
                              <td className="px-3 py-2.5 text-xs text-slate-600">{f.quantity_liters ?? 0} L</td>
                              <td className="px-3 py-2.5"><Money value={f.rate_per_liter} /></td>
                              <td className="px-3 py-2.5"><Money value={f.total_amount} tone="amber" strong /></td>
                              <td className="px-3 py-2.5"><Badge tone="sky">⛽ {f.fuel_type || '—'}</Badge></td>
                              <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[150px] hidden xl:table-cell">{f.station || '—'}</td>
                              <td className="px-3 py-2.5">
                                <RowActions onEdit={() => openEdit(f)}
                                  onDelete={() => setConfirmDelete({ id: f.id, name: `${f.vehicle_no || vehicleNo(f.vehicle) || '#' + f.id} - ${f.date?.slice(0, 10) || ''}`, type: 'fuel' })} />
                              </td>
                            </Tr>
                          ))}
                        </tbody>
                      </table>
                    </div>}
              {fuelPage.pager}
            </Panel>
          </div>
        )}
      </div>
    );
  };

  const renderTable = () => {
    if (tab === 'vehicles') return vehiclesSection();
    if (tab === 'drivers') return driversSection();
    if (tab === 'routesStops') return routesStopsSection();
    return tripsFuelSection();
  };

  /* ============================== MODAL ============================== */

  const getModalIcon = () => {
    if (tab === 'vehicles') return editing ? '✏️' : '🚌';
    if (tab === 'drivers') return editing ? '✏️' : '🧑‍✈️';
    if (tab === 'routesStops') return modalType === 'route' ? (editing ? '✏️' : '🛣️') : (editing ? '✏️' : '📍');
    if (subTab === 'trips') return editing ? '✏️' : '🚍';
    return editing ? '✏️' : '⛽';
  };

  const getModalTitle = () => {
    const action = editing ? 'Edit' : 'Add New';
    if (tab === 'vehicles') return `${action} Vehicle`;
    if (tab === 'drivers') return `${action} Driver`;
    if (tab === 'routesStops') return `${action} ${modalType === 'route' ? 'Route' : 'Stop' }`;
    if (subTab === 'trips') return `${action} Trip`;
    return `${action} Fuel Log`;
  };

  const getModalSubtitle = () => {
    if (tab === 'vehicles') return 'Registration, capacity and validity dates';
    if (tab === 'drivers') return 'Contact, license and salary details';
    if (tab === 'routesStops') return modalType === 'route' ? 'Route path, distance and fare' : 'Pickup point, order and fare';
    if (subTab === 'trips') return 'Pair a route with a vehicle, driver and timing';
    return 'Litres, rate, station and odometer';
  };

  const renderForm = () => {
    if (tab === 'vehicles') return (
      <div className="space-y-4">
        <GroupLabel emoji="🚌">Vehicle basics</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Vehicle No" required hint="e.g. Ba 2 Kha 1234"><input className={inp} value={form.vehicle_no || ''} onChange={e => setField('vehicle_no', e.target.value)} /></Field>
          <Field label="Model"><input className={inp} value={form.model || ''} placeholder="e.g. Tata LP 709" onChange={e => setField('model', e.target.value)} /></Field>
          <Field label="Capacity" hint="Total seats"><input type="number" className={inp} value={form.capacity || 0} onChange={e => setField('capacity', Number(e.target.value))} /></Field>
          <Field label="Vehicle Type" required>
            <SearchableSelect className={inp} value={form.vehicle_type || 'Bus'}
              onChange={v => setField('vehicle_type', v)}
              options={VEHICLE_TYPES.map(t => ({ value: t, label: t }))} />
          </Field>
          <Field label="Color"><input className={inp} value={form.color || ''} placeholder="e.g. Blue" onChange={e => setField('color', e.target.value)} /></Field>
          <Field label="Engine No"><input className={inp} value={form.engine_no || ''} onChange={e => setField('engine_no', e.target.value)} /></Field>
          <Field label="Chassis No"><input className={inp} value={form.chassis_no || ''} onChange={e => setField('chassis_no', e.target.value)} /></Field>
        </div>

        <GroupLabel emoji="📄">Documents & validity</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <NepaliDateField label="Insurance Expiry" value={form.insurance_expiry || ''} onChange={v => setField('insurance_expiry', v)} />
          <NepaliDateField label="Fitness Expiry" value={form.fitness_expiry || ''} onChange={v => setField('fitness_expiry', v)} />
          <NepaliDateField label="Tax Token Expiry" value={form.tax_token_expiry || ''} onChange={v => setField('tax_token_expiry', v)} />
        </div>
        <Field label="Remarks"><input className={inp} value={form.remarks || ''} placeholder="Anything worth remembering" onChange={e => setField('remarks', e.target.value)} /></Field>
        <ToggleRow checked={!!form.is_active} onChange={v => setField('is_active', v)} title="Active" sub="This vehicle is part of the running fleet" />
      </div>
    );

    if (tab === 'drivers') return (
      <div className="space-y-4">
        <GroupLabel emoji="🧑‍✈️">Driver profile</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Name" required><input className={inp} value={form.name || ''} onChange={e => setField('name', e.target.value)} /></Field>
          <Field label="License No"><input className={inp} value={form.license_no || ''} onChange={e => setField('license_no', e.target.value)} /></Field>
          <Field label="Phone" required><input className={inp} value={form.phone || ''} placeholder="98XXXXXXXX" onChange={e => setField('phone', e.target.value)} /></Field>
          <Field label="Alternate Phone"><input className={inp} value={form.alternate_phone || ''} onChange={e => setField('alternate_phone', e.target.value)} /></Field>
          <Field label="Address"><input className={inp} value={form.address || ''} onChange={e => setField('address', e.target.value)} /></Field>
          <Field label="Salary (Rs.)"><input type="number" className={inp} value={form.salary || 0} onChange={e => setField('salary', Number(e.target.value))} /></Field>
        </div>

        <GroupLabel emoji="📄">License & joining</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <NepaliDateField label="License Expiry" value={form.license_expiry || ''} onChange={v => setField('license_expiry', v)} />
          <NepaliDateField label="Joining Date" value={form.joining_date || ''} onChange={v => setField('joining_date', v)} />
        </div>
        <ToggleRow checked={!!form.is_active} onChange={v => setField('is_active', v)} title="Active" sub="Available to be assigned to trips" />
      </div>
    );

    if (tab === 'routesStops') {
      if (modalType === 'stop') return (
        <div className="space-y-4">
          <GroupLabel emoji="📍">Pickup point details</GroupLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Route" required>
              <SearchableSelect className={inp} value={form.route || 0} onChange={(val) => setField('route', Number(val))} options={[{ value: 0, label: 'Select' }, ...routes.map(r => ({ value: r.id, label: r.name }))]} />
            </Field>
            <Field label="Stop Name" required><input className={inp} value={form.name || ''} onChange={e => setField('name', e.target.value)} /></Field>
            <Field label="Order" hint="Sequence on the route"><input type="number" className={inp} value={form.order || 0} onChange={e => setField('order', Number(e.target.value))} /></Field>
            <Field label="Arrival Time"><input type="time" className={inp} value={form.arrival_time || ''} onChange={e => setField('arrival_time', e.target.value)} /></Field>
            <Field label="Fare From Start"><input type="number" className={inp} value={form.fare_from_start || 0} onChange={e => setField('fare_from_start', Number(e.target.value))} /></Field>
            <Field label="Distance From Start (km)" hint="Used by distance-based fare slabs">
              <input type="number" step="0.01" className={inp} value={form.distance_km || 0} onChange={e => setField('distance_km', Number(e.target.value))} />
            </Field>
          </div>
        </div>
      );
      return (
        <div className="space-y-4">
          <GroupLabel emoji="🛣️">Route path</GroupLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Route Name" required><input className={inp} value={form.name || ''} onChange={e => setField('name', e.target.value)} /></Field>
            <Field label="Start Point"><input className={inp} value={form.start_point || ''} placeholder="e.g. School gate" onChange={e => setField('start_point', e.target.value)} /></Field>
            <Field label="End Point"><input className={inp} value={form.end_point || ''} placeholder="e.g. Baneshwor" onChange={e => setField('end_point', e.target.value)} /></Field>
            <Field label="Distance (km)"><input type="number" className={inp} value={form.distance_km || 0} onChange={e => setField('distance_km', Number(e.target.value))} /></Field>
            <Field label="Fare Amount (Rs.)"><input type="number" className={inp} value={form.fare_amount || 0} onChange={e => setField('fare_amount', Number(e.target.value))} /></Field>
            <Field label="Duration (min)"><input type="number" className={inp} value={form.duration_minutes || 0} onChange={e => setField('duration_minutes', Number(e.target.value))} /></Field>
          </div>
          <ToggleRow checked={!!form.is_active} onChange={v => setField('is_active', v)} title="Active" sub="Students can be allocated to this route" />
        </div>
      );
    }

    if (subTab === 'trips') return (
      <div className="space-y-4">
        <GroupLabel emoji="🚍">Route & crew</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Route" required>
            <SearchableSelect className={inp} value={form.route || 0} onChange={(val) => setField('route', Number(val))} options={[{ value: 0, label: 'Select' }, ...routes.map(r => ({ value: r.id, label: r.name }))]} />
          </Field>
          <Field label="Vehicle" required>
            <SearchableSelect className={inp} value={form.vehicle || 0} onChange={(val) => setField('vehicle', Number(val))} options={[{ value: 0, label: 'Select' }, ...vehicles.filter(v => v.is_active).map(v => ({ value: v.id, label: `${v.vehicle_no} (${v.model})` }))]} />
          </Field>
          <Field label="Driver">
            <SearchableSelect className={inp} value={form.driver || 0} onChange={(val) => setField('driver', Number(val))} options={[{ value: 0, label: 'Select' }, ...drivers.filter(d => d.is_active).map(d => ({ value: d.id, label: d.name }))]} />
          </Field>
          <NepaliDateField label="Trip Date" value={form.trip_date || ''} onChange={v => setField('trip_date', v)} />
          <Field label="Departure Time"><input type="time" className={inp} value={form.departure_time || ''} onChange={e => setField('departure_time', e.target.value)} /></Field>
          <Field label="Arrival Time"><input type="time" className={inp} value={form.arrival_time || ''} onChange={e => setField('arrival_time', e.target.value)} /></Field>
          <Field label="Status">
            <SearchableSelect className={inp} value={form.status || 'Scheduled'}
              onChange={val => setField('status', val)} options={TRIP_STATUS_OPTIONS} />
          </Field>
          <Field label="Notes"><input className={inp} value={form.notes || ''} onChange={e => setField('notes', e.target.value)} /></Field>
        </div>
      </div>
    );

    return (
      <div className="space-y-4">
        <GroupLabel emoji="⛽">Refuelling details</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Vehicle" required>
            <SearchableSelect className={inp} value={form.vehicle || 0} onChange={(val) => setField('vehicle', Number(val))} options={[{ value: 0, label: 'Select' }, ...vehicles.filter(v => v.is_active).map(v => ({ value: v.id, label: v.vehicle_no }))]} />
          </Field>
          <NepaliDateField label="Date" value={form.date || ''} onChange={v => setField('date', v)} />
          <Field label="Quantity (Liters)" required><input type="number" className={inp} value={form.quantity_liters || 0} onChange={e => setField('quantity_liters', Number(e.target.value))} /></Field>
          <Field label="Rate Per Liter" required><input type="number" className={inp} value={form.rate_per_liter || 0} onChange={e => setField('rate_per_liter', Number(e.target.value))} /></Field>
          <Field label="Total Amount" hint="Litres × rate, saved with the record">
            <input className={`${inp} bg-slate-50 font-bold`} readOnly
              value={`Rs. ${(Number(form.quantity_liters || 0) * Number(form.rate_per_liter || 0)).toLocaleString()}`} />
          </Field>
          <Field label="Fuel Type">
            <SearchableSelect className={inp} value={form.fuel_type || 'Diesel' } onChange={(val) => setField('fuel_type', val)} options={[{ value: 'Diesel', label: '⛽ Diesel' }, { value: 'Petrol', label: '⛽ Petrol' }, { value: 'CNG', label: '⛽ CNG' }, { value: 'Electric', label: '⚡ Electric' }]} />
          </Field>
          <Field label="Station"><input className={inp} value={form.station || ''} onChange={e => setField('station', e.target.value)} /></Field>
          <Field label="Odometer Reading"><input type="number" className={inp} value={form.odometer_reading || 0} onChange={e => setField('odometer_reading', Number(e.target.value))} /></Field>
          <Field label="Remarks"><input className={inp} value={form.remarks || ''} onChange={e => setField('remarks', e.target.value)} /></Field>
        </div>
      </div>
    );
  };

  /* ============================== HEADER ============================= */

  const activeCount = tab === 'vehicles' ? vehicles.length : tab === 'drivers' ? drivers.length : tab === 'routesStops' ? routes.length : trips.length + fuelLogs.length;

  const activeVehicles = vehicles.filter(v => v.is_active).length;
  const totalSeats = vehicles.filter(v => v.is_active).reduce((s, v) => s + Number(v.capacity || 0), 0);
  const fuelSpend = fuelLogs.reduce((s, f) => s + Number(f.total_amount || 0), 0);

  const tabCounts: Record<Tab, number> = {
    vehicles: vehicles.length,
    drivers: drivers.length,
    routesStops: routes.length + stops.length,
    tripsFuel: trips.length + fuelLogs.length,
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🚌" title="Transport"
        subtitle="Buses, routes, trips and happy little riders 💙"
        badge={{ emoji: '🚌', value: loading ? '—' : activeCount, label: 'Records' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🚌" label="Vehicles" value={loading ? '—' : vehicles.length} tint="bg-sky-400" hint={`${activeVehicles} active`} />
        <StatCard dense theme={theme} emoji="🧑‍✈️" label="Drivers" value={loading ? '—' : drivers.length} tint="bg-indigo-400" hint={`${drivers.filter(d => d.is_active).length} active`} />
        <StatCard dense theme={theme} emoji="💺" label="Seats" value={loading ? '—' : totalSeats} tint="bg-violet-400" hint="active fleet capacity" />
        <StatCard dense theme={theme} emoji="🛣️" label="Routes" value={loading ? '—' : routes.length} tint="bg-emerald-400" hint={`${stops.length} stops mapped`} />
        <StatCard dense theme={theme} emoji="⛽" label="Fuel Spend" value={loading ? '—' : `Rs. ${Math.round(fuelSpend).toLocaleString()}`} tint="bg-amber-400" hint={`${fuelLogs.length} refuels`} />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-4"
        tabs={TABS.map(t => ({ ...t, count: tabCounts[t.key] }))}
        active={tab} onChange={changeTab} />

      {!loading && vehicles.length > 0 && (
        <NoticeBar tone="sky" emoji="🚌">
          <b>{activeVehicles}</b> of {vehicles.length} vehicles on the road 🛣️ · {routes.length} routes mapped · {stops.length} pickup points 📍 · {trips.length} trips logged 🚍
        </NoticeBar>
      )}

      {renderTable()}

      {showModal && (
        <Modal wide={tab === 'vehicles'} theme={theme} emoji={getModalIcon()} title={getModalTitle()}
          subtitle={getModalSubtitle()} onClose={() => setShowModal(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={handleSubmit}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all">
                {editing ? 'Update' : 'Create'} ✓
              </button>
            </div>
          }>
          {renderForm()}
        </Modal>
      )}

      <DeleteConfirmModal open={!!confirmDelete} name={confirmDelete?.name || ''} label={confirmDelete?.type || 'item' } onConfirm={handleDelete} onCancel={() => setConfirmDelete(null)} />

      {toastMsg && (
        <div className={`fixed bottom-6 right-6 px-5 py-3 rounded-2xl shadow-xl text-sm font-semibold animate-slideUp z-[100] flex items-center gap-2 text-white ${
          toastMsg.type === 'success'
            ? 'bg-gradient-to-r from-sky-500 to-indigo-500 shadow-sky-200/50'
            : 'bg-gradient-to-r from-rose-500 to-rose-400 shadow-rose-200/50'}`}>
          <span className="text-base">{toastMsg.type === 'success' ? '✅' : '⚠️'}</span>
          {toastMsg.message}
        </div>
      )}
    </div>
  );
}
