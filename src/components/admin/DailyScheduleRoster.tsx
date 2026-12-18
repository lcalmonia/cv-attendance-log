import React, { useEffect, useState } from 'react';
import { ArrowUpDown, CalendarDays, Clock3, RefreshCw, Users, Plus, Pencil, Trash2, X } from 'lucide-react';
import { Business, PayrollPeriod, Schedule } from '../../types';
import { api } from '../../services/api';

type RosterRow = Omit<Schedule, 'isWorkingDay' | 'id'> & { id: string | null; isWorkingDay: boolean | null; scheduleState: 'working' | 'rest_day' | 'missing';
  employeeName: string;
  employeeCode: string;
  businessName: string;
};

const todayPH = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

const displayTime = (value?: string) => {
  if (!value) return '—';
  const [hour, minute] = value.split(':').map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return value;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;
};

export const DailyScheduleRoster: React.FC<{ managerMode?: boolean }> = ({ managerMode = false }) => {
  const [date, setDate] = useState(todayPH());
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setBusinessId] = useState('');
  const [sortBy, setSortBy] = useState<'employee' | 'dutyTime' | 'schedule'>('employee');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [editing, setEditing] = useState<RosterRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ isWorkingDay: true, requiredTimeIn: '09:00', requiredTimeOut: '17:00', breakOut: '', breakIn: '', requireBreakOut: false, requireBreakIn: false, notes: '' });

  const load = async (selectedDate = date) => {
    if (!selectedDate) return;
    setLoading(true);
    setError('');
    try {
      const result = await api.admin.getDailyScheduleRoster(selectedDate, managerMode ? undefined : businessId);
      setRows(result);
    } catch (e) {
      setRows([]);
      setError(e instanceof Error ? e.message : 'Unable to load the daily schedule.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(date); }, [date, businessId]);
  useEffect(() => { if (!managerMode) void api.admin.getBusinesses().then(setBusinesses).catch((e) => setError(e instanceof Error ? e.message : 'Unable to load businesses.')); void api.admin.getPeriods().then(setPeriods).catch((e) => setError(e instanceof Error ? e.message : 'Unable to load payroll periods.')); }, [managerMode]);

  const selectedPeriod = periods.find((p) => date >= p.startDate.slice(0, 10) && date <= p.endDate.slice(0, 10));
  const canEditDate = selectedPeriod?.status === 'open';
  const rowCanEdit = (row: RosterRow) => (row.payrollPeriodId ? periods.find((p) => p.id === row.payrollPeriodId)?.status : selectedPeriod?.status) === 'open';
  const openEditor = (row: RosterRow) => {
    setEditing(row);
    setForm({ isWorkingDay: row.scheduleState !== 'rest_day', requiredTimeIn: row.requiredTimeIn || '09:00', requiredTimeOut: row.requiredTimeOut || '17:00', breakOut: row.breakOut || '', breakIn: row.breakIn || '', requireBreakOut: Boolean(row.requireBreakOut), requireBreakIn: Boolean(row.requireBreakIn), notes: row.notes || '' });
  };
  const saveEditor = async () => {
    const targetPeriod = editing?.payrollPeriodId ? periods.find((p) => p.id === editing.payrollPeriodId) : selectedPeriod;
    if (!editing || !targetPeriod || targetPeriod.status !== 'open') return;
    setSaving(true); setError('');
    try {
      await api.admin.saveSchedule({ id: editing.id || undefined, employeeId: editing.employeeId, payrollPeriodId: targetPeriod.id, date, ...form });
      setEditing(null); await load(date);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save schedule.'); }
    finally { setSaving(false); }
  };
  const removeSchedule = async (row: RosterRow) => {
    if (!row.id || !window.confirm('Delete ' + row.employeeName + '\'s schedule for ' + date + ' only?')) return;
    setError('');
    try { await api.admin.deleteSchedule(row.id); await load(date); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to delete schedule.'); }
  };

  const working = rows.filter((row) => row.isWorkingDay);
  const off = rows.filter((row) => row.scheduleState === 'rest_day');
  const missing = rows.filter((row) => row.scheduleState === 'missing');
  const sortedRows = [...rows].sort((a, b) => {
    let comparison = 0;
    if (sortBy === 'employee') comparison = a.employeeName.localeCompare(b.employeeName);
    else if (sortBy === 'dutyTime') { const minutes = (value?: string | null) => { if (!value) return Number.MAX_SAFE_INTEGER; const parts = value.split(':').map(Number); return parts[0] * 60 + parts[1]; }; comparison = minutes(a.requiredTimeIn) - minutes(b.requiredTimeIn); if (comparison === 0) comparison = minutes(a.requiredTimeOut) - minutes(b.requiredTimeOut); }
    else { const rank = { working: 0, rest_day: 1, missing: 2 }; comparison = rank[a.scheduleState] - rank[b.scheduleState]; }
    return comparison * (sortDirection === 'asc' ? 1 : -1);
  });
  const toggleSort = (key: 'employee' | 'dutyTime' | 'schedule') => { if (sortBy === key) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc'); else { setSortBy(key); setSortDirection('asc'); } };
  const sortHeader = (label: string, key: 'employee' | 'dutyTime' | 'schedule') => <button type="button" onClick={() => toggleSort(key)} className="inline-flex items-center gap-1.5 hover:text-white" aria-label={label}>{label}<ArrowUpDown className="w-3.5 h-3.5" />{sortBy === key ? (sortDirection === 'asc' ? '↑' : '↓') : null}</button>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><CalendarDays className="w-6 h-6 text-blue-400" />Daily Employee Schedule</h1>
          <p className="text-sm text-slate-400 mt-1">{managerMode ? 'Schedules for employees in your assigned business.' : 'Schedules across all businesses and employees.'}</p>
        </div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="w-full sm:max-w-xs">
          <label htmlFor="roster-date" className="block text-xs font-medium text-slate-400 mb-2">Select Duty Date</label>
          <input id="roster-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500" />
        </div>
        {!managerMode && <div className="w-full sm:max-w-xs"><label htmlFor="roster-business" className="block text-xs font-medium text-slate-400 mb-2">Filter Business</label><select id="roster-business" value={businessId} onChange={(e) => setBusinessId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white"><option value="">All Businesses</option>{businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}</select></div>}
        <div className="text-xs text-slate-500 pb-2">Showing schedules assigned to this date.</div>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Scheduled to work</div>
          <div className="text-2xl font-bold text-white mt-1">{loading ? '—' : working.length}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-xs text-slate-400">Rest day / Off</div>
          <div className="text-2xl font-bold text-white mt-1">{loading ? '—' : off.length}</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
          <Users className="w-4 h-4 text-blue-400" />
          <h2 className="font-semibold text-white">Employee Duty List</h2>
          <span className="ml-auto text-xs text-slate-500">{rows.length} employee(s)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[620px]">
            <thead className="bg-slate-950/80 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">{sortHeader("Employee", "employee")}</th>
                {!managerMode && <th className="px-4 py-3">Business</th>}
                <th className="px-4 py-3">{sortHeader("Duty Time", "dutyTime")}</th>
                <th className="px-4 py-3">Break</th>
                <th className="px-4 py-3">{sortHeader("Schedule", "schedule")}</th><th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? <tr><td colSpan={managerMode ? 5 : 6} className="px-4 py-10 text-center text-slate-500">Loading schedules…</td></tr>
                : rows.length === 0 ? <tr><td colSpan={managerMode ? 4 : 5} className="px-4 py-10 text-center text-slate-500">No employee schedules found for this date.</td></tr>
                : sortedRows.map((row) => <tr key={row.employeeId} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3"><div className="font-medium text-white">{row.employeeName}</div><div className="text-xs text-slate-500">{row.employeeCode}</div></td>
                  {!managerMode && <td className="px-4 py-3 text-slate-300">{row.businessName}</td>}
                  <td className="px-4 py-3 text-slate-200">{row.scheduleState === 'working' ? <span className="inline-flex items-center gap-1.5"><Clock3 className="w-3.5 h-3.5 text-blue-400" />{displayTime(row.requiredTimeIn)} – {displayTime(row.requiredTimeOut)}</span> : '—'}</td>
                  <td className="px-4 py-3 text-slate-400">{row.scheduleState === 'working' && (row.breakOut || row.breakIn) ? `${displayTime(row.breakOut)} – ${displayTime(row.breakIn)}` : '—'}</td>
                  <td className="px-4 py-3">{row.scheduleState === "working" ? <span className="rounded-full bg-emerald-950 px-2.5 py-1 text-xs text-emerald-300">Working</span> : row.scheduleState === "rest_day" ? <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">Rest day / Off</span> : <span className="rounded-full bg-amber-950 px-2.5 py-1 text-xs text-amber-300">No Schedule Assigned</span>}</td><td className="px-4 py-3"><div className="flex items-center gap-2">{row.id ? <><button type="button" disabled={!rowCanEdit(row)} onClick={() => openEditor(row)} className="rounded-md bg-blue-950 px-2 py-1.5 text-xs text-blue-200 disabled:opacity-40" title="Edit selected date"><Pencil className="h-3.5 w-3.5" /></button><button type="button" disabled={!rowCanEdit(row)} onClick={() => void removeSchedule(row)} className="rounded-md bg-red-950 px-2 py-1.5 text-xs text-red-200 disabled:opacity-40" title="Delete selected date"><Trash2 className="h-3.5 w-3.5" /></button></> : <button type="button" disabled={!rowCanEdit(row)} onClick={() => openEditor(row)} className="rounded-md bg-emerald-950 px-2 py-1.5 text-xs text-emerald-200 disabled:opacity-40"><Plus className="mr-1 inline h-3.5 w-3.5" />Create</button>}</div></td>
                </tr>)}
            </tbody>
          </table>
        </div>
      </div>
      {editing && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4">
        <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="text-lg font-semibold text-white">{editing.id ? 'Edit Daily Schedule' : 'Create Daily Schedule'}</h3><p className="text-xs text-slate-400">{editing.employeeName} · {date} · Selected date only</p></div><button onClick={() => setEditing(null)} className="rounded-md p-1 text-slate-400"><X className="h-5 w-5" /></button></div>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" checked={form.isWorkingDay} onChange={e => setForm(v => ({...v,isWorkingDay:e.target.checked}))} /> Working day (uncheck for rest day)</label>
            {form.isWorkingDay && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-400">Time In<input type="time" value={form.requiredTimeIn} onChange={e=>setForm(v=>({...v,requiredTimeIn:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white" /></label>
              <label className="text-xs text-slate-400">Time Out<input type="time" value={form.requiredTimeOut} onChange={e=>setForm(v=>({...v,requiredTimeOut:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white" /></label>
              <label className="text-xs text-slate-400">Break Out<input type="time" value={form.breakOut} onChange={e=>setForm(v=>({...v,breakOut:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white" /></label>
              <label className="text-xs text-slate-400">Break In<input type="time" value={form.breakIn} onChange={e=>setForm(v=>({...v,breakIn:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white" /></label>
              <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={form.requireBreakOut} onChange={e=>setForm(v=>({...v,requireBreakOut:e.target.checked,requireBreakIn:e.target.checked?false:v.requireBreakIn}))} /> Require Break Out</label>
              <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={form.requireBreakIn} onChange={e=>setForm(v=>({...v,requireBreakIn:e.target.checked,requireBreakOut:e.target.checked?true:v.requireBreakOut}))} /> Require Break In</label>
            </div>}
            <label className="block text-xs text-slate-400">Notes<textarea value={form.notes} onChange={e=>setForm(v=>({...v,notes:e.target.value}))} rows={2} maxLength={500} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-white" /></label>
          </div>
          <div className="mt-5 flex justify-end gap-2"><button onClick={()=>setEditing(null)} className="rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-200">Cancel</button><button disabled={saving || !canEditDate} onClick={()=>void saveEditor()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving?'Saving…':'Save Schedule'}</button></div>
        </div>
      </div>}
      {!canEditDate && <p className="text-xs text-amber-300">Schedule changes are available only when the selected date belongs to an open payroll period.</p>}
    </div>
  );
};
