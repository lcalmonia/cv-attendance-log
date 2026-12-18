import React, { useEffect, useState } from 'react';
import { ArrowUpDown, CalendarDays, Clock3, RefreshCw, Users } from 'lucide-react';
import { Business, Schedule } from '../../types';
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
  useEffect(() => { if (!managerMode) void api.admin.getBusinesses().then(setBusinesses).catch((e) => setError(e instanceof Error ? e.message : 'Unable to load businesses.')); }, [managerMode]);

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
                <th className="px-4 py-3">{sortHeader("Schedule", "schedule")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? <tr><td colSpan={managerMode ? 4 : 5} className="px-4 py-10 text-center text-slate-500">Loading schedules…</td></tr>
                : rows.length === 0 ? <tr><td colSpan={managerMode ? 4 : 5} className="px-4 py-10 text-center text-slate-500">No employee schedules found for this date.</td></tr>
                : sortedRows.map((row) => <tr key={row.employeeId} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3"><div className="font-medium text-white">{row.employeeName}</div><div className="text-xs text-slate-500">{row.employeeCode}</div></td>
                  {!managerMode && <td className="px-4 py-3 text-slate-300">{row.businessName}</td>}
                  <td className="px-4 py-3 text-slate-200">{row.scheduleState === 'working' ? <span className="inline-flex items-center gap-1.5"><Clock3 className="w-3.5 h-3.5 text-blue-400" />{displayTime(row.requiredTimeIn)} – {displayTime(row.requiredTimeOut)}</span> : '—'}</td>
                  <td className="px-4 py-3 text-slate-400">{row.scheduleState === 'working' && (row.breakOut || row.breakIn) ? `${displayTime(row.breakOut)} – ${displayTime(row.breakIn)}` : '—'}</td>
                  <td className="px-4 py-3">{row.scheduleState === "working" ? <span className="rounded-full bg-emerald-950 px-2.5 py-1 text-xs text-emerald-300">Working</span> : row.scheduleState === "rest_day" ? <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">Rest day / Off</span> : <span className="rounded-full bg-amber-950 px-2.5 py-1 text-xs text-amber-300">No Schedule Assigned</span>}</td>
                </tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
