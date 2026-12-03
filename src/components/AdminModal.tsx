import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  Download,
  Loader2,
  MapPin,
  PhoneCall,
  Power,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  buildCsv,
  getCloudConfig,
  loadAllCallLogs,
  loadAllUsers,
  saveCloudConfig,
  syncLocalDataToCloud,
  testCloudConnection,
  updateUserRole,
} from '../services/storage';
import type {
  CallRecord,
  CloudConfig,
  CloudHealthReport,
  ParkingSpot,
  PublicUser,
} from '../types';
import { formatPriceLabel } from '../utils/geo';

interface AdminModalProps {
  currentUser: PublicUser;
  allSpots: ParkingSpot[];
  cloudConnected: boolean;
  onClose: () => void;
  onAdminToggleSpot: (spot: ParkingSpot) => Promise<void>;
  onAdminDeleteSpot: (spotId: string) => Promise<void>;
  onSelectSpotOnMap: (spot: ParkingSpot) => void;
  onCloudConfigUpdated: () => Promise<void>;
  onCurrentUserUpdated: (user: PublicUser) => void;
}

const SUPABASE_SQL_SNIPPET = `create table if not exists public.app_users (
  id text primary key,
  name text not null,
  email text not null unique,
  phone text not null unique,
  password_hash text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.parking_spots (
  id text primary key,
  owner_id text not null,
  owner_name text not null,
  contact_phone text not null,
  title text not null,
  area text not null,
  city text default '',
  address text not null,
  lat double precision not null,
  lng double precision not null,
  price numeric not null,
  currency text default '₹',
  pricing_unit text default 'hour',
  vehicle_types jsonb default '["car"]'::jsonb,
  total_slots integer default 1,
  available_slots integer default 1,
  is_available boolean default true,
  open_hours text default '24/7 Access',
  amenities jsonb default '[]'::jsonb,
  notes text,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.call_logs (
  id text primary key,
  user_id text not null,
  caller_name text not null,
  caller_phone text default '',
  spot_id text not null,
  spot_title text not null,
  spot_area text default '',
  owner_name text not null,
  contact_phone text not null,
  price_label text default '',
  called_at timestamptz not null default now()
);

alter table public.app_users enable row level security;
alter table public.parking_spots enable row level security;
alter table public.call_logs enable row level security;

create policy "parknear_users_all" on public.app_users for all using (true) with check (true);
create policy "parknear_spots_all" on public.parking_spots for all using (true) with check (true);
create policy "parknear_calls_all" on public.call_logs for all using (true) with check (true);`;

function downloadCsvFile(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function AdminModal({
  currentUser,
  allSpots,
  cloudConnected,
  onClose,
  onAdminToggleSpot,
  onAdminDeleteSpot,
  onSelectSpotOnMap,
  onCloudConfigUpdated,
  onCurrentUserUpdated,
}: AdminModalProps) {
  const [tab, setTab] = useState<'users' | 'spots' | 'calls' | 'database'>('users');
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [dataSource, setDataSource] = useState<'cloud' | 'local'>(
    cloudConnected ? 'cloud' : 'local'
  );
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Cloud DB setup state
  const [cloud, setCloud] = useState<CloudConfig>(() => getCloudConfig());
  const [health, setHealth] = useState<CloudHealthReport | null>(null);
  const [testingCloud, setTestingCloud] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  const loadAdminData = async () => {
    setLoading(true);
    const [usersRes, callsRes] = await Promise.all([
      loadAllUsers(),
      loadAllCallLogs(),
    ]);
    setUsers(usersRes.users);
    setCalls(callsRes.calls);
    setDataSource(
      usersRes.source === 'cloud' || callsRes.source === 'cloud'
        ? 'cloud'
        : 'local'
    );
    setLoading(false);
  };

  useEffect(() => {
    void loadAdminData();
  }, []);

  const spotsByOwner = useMemo(() => {
    const counts = new Map<string, number>();
    allSpots.forEach((s) => {
      counts.set(s.ownerId, (counts.get(s.ownerId) ?? 0) + 1);
    });
    return counts;
  }, [allSpots]);

  const callsByUser = useMemo(() => {
    const counts = new Map<string, number>();
    calls.forEach((c) => {
      counts.set(c.userId, (counts.get(c.userId) ?? 0) + 1);
    });
    return counts;
  }, [calls]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const filteredSpots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allSpots;
    return allSpots.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.contactPhone.toLowerCase().includes(q)
    );
  }, [allSpots, searchQuery]);

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return calls;
    return calls.filter(
      (c) =>
        c.callerName.toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q) ||
        c.spotTitle.toLowerCase().includes(q) ||
        c.contactPhone.toLowerCase().includes(q)
    );
  }, [calls, searchQuery]);

  const openSpotsCount = allSpots.filter(
    (s) => s.isAvailable && s.availableSlots > 0
  ).length;

  const handleToggleUserRole = async (target: PublicUser) => {
    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    const updated = await updateUserRole(target.id, nextRole);
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    if (updated.id === currentUser.id) {
      onCurrentUserUpdated(updated);
    }
  };

  const handleExportUsersCsv = () => {
    const csv = buildCsv(
      ['User ID', 'Name', 'Email', 'Phone', 'Role', 'Spots Listed', 'Calls Made', 'Joined At'],
      users.map((u) => [
        u.id,
        u.name,
        u.email,
        u.phone,
        u.role,
        spotsByOwner.get(u.id) ?? 0,
        callsByUser.get(u.id) ?? 0,
        u.createdAt,
      ])
    );
    downloadCsvFile('parknear-users.csv', csv);
  };

  const handleExportCallsCsv = () => {
    const csv = buildCsv(
      ['Call ID', 'Caller Name', 'Caller Phone', 'Parking Spot', 'Area', 'Owner Name', 'Owner Phone', 'Price', 'Called At'],
      calls.map((c) => [
        c.id,
        c.callerName,
        c.callerPhone,
        c.spotTitle,
        c.spotArea,
        c.ownerName,
        c.contactPhone,
        c.priceLabel,
        c.calledAt,
      ])
    );
    downloadCsvFile('parknear-call-logs.csv', csv);
  };

  const handleSaveCloudConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSyncNotice(null);
    saveCloudConfig(cloud);
    if (cloud.enabled && cloud.supabaseUrl && cloud.supabaseAnonKey) {
      setTestingCloud(true);
      const report = await testCloudConnection(cloud);
      setHealth(report);
      setTestingCloud(false);
    } else {
      setHealth(null);
    }
    await onCloudConfigUpdated();
    await loadAdminData();
    setSyncNotice('Database configuration saved and refreshed.');
  };

  const handleTestCloud = async () => {
    setTestingCloud(true);
    setSyncNotice(null);
    const report = await testCloudConnection(cloud);
    setHealth(report);
    setTestingCloud(false);
  };

  const handlePushLocalToCloud = async () => {
    setSyncingCloud(true);
    setSyncNotice(null);
    try {
      saveCloudConfig({ ...cloud, enabled: true });
      const result = await syncLocalDataToCloud();
      await onCloudConfigUpdated();
      await loadAdminData();
      setSyncNotice(
        `Synced ${result.usersSynced} users, ${result.spotsSynced} parking spots, and ${result.callsSynced} call logs to Supabase PostgreSQL!`
      );
    } catch (err) {
      setSyncNotice(
        err instanceof Error ? err.message : 'Failed to push local data to cloud.'
      );
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SNIPPET);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-sm sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-dashboard-title"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="admin-dashboard-title"
                  className="text-base font-extrabold"
                >
                  ParkNear Admin Dashboard
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    dataSource === 'cloud'
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                      : 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                  }`}
                >
                  <Database className="h-3 w-3" />
                  {dataSource === 'cloud'
                    ? 'Supabase PostgreSQL'
                    : 'Browser LocalStorage'}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Manage registered users, parking listings, call logs &amp; PostgreSQL cloud sync
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              title="Refresh data"
              className="rounded-lg bg-white/10 p-2 text-slate-200 hover:bg-white/20 hover:text-white cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-white/10 p-2 text-slate-200 hover:bg-white/20 hover:text-white cursor-pointer"
              aria-label="Close admin dashboard"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Users className="h-3.5 w-3.5 text-blue-600" />
              Registered Users
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {users.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              Parking Spots
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {allSpots.length}{' '}
              <span className="text-xs font-semibold text-emerald-600">
                ({openSpotsCount} open)
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <PhoneCall className="h-3.5 w-3.5 text-indigo-600" />
              Direct Calls Made
            </div>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {calls.length}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Cloud className="h-3.5 w-3.5 text-sky-600" />
              Database Mode
            </div>
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              {dataSource === 'cloud' ? 'Cloud PostgreSQL' : 'Local Only'}
            </p>
            {dataSource === 'local' && (
              <button
                type="button"
                onClick={() => setTab('database')}
                className="mt-0.5 text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Connect Supabase →
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 pt-2">
          <div className="flex gap-1 overflow-x-auto text-xs font-bold">
            {(
              [
                { id: 'users', label: `Users (${users.length})` },
                { id: 'spots', label: `All Spots (${allSpots.length})` },
                { id: 'calls', label: `Call Logs (${calls.length})` },
                { id: 'database', label: 'PostgreSQL / Supabase DB' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSearchQuery('');
                }}
                className={`whitespace-nowrap border-b-2 px-3 py-2.5 transition cursor-pointer ${
                  tab === item.id
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab !== 'database' && (
            <div className="relative mb-2 w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter ${tab}...`}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* USERS TAB */}
          {tab === 'users' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Every user registered on ParkNear (passwords are hashed with SHA-256 and never shown).
                </p>
                <button
                  type="button"
                  onClick={handleExportUsersCsv}
                  disabled={users.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Users CSV
                </button>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-12 text-xs font-semibold text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading users...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
                  No registered users match your filter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">User</th>
                        <th className="px-3.5 py-2.5">Phone</th>
                        <th className="px-3.5 py-2.5">Role</th>
                        <th className="px-3.5 py-2.5 text-center">Spots</th>
                        <th className="px-3.5 py-2.5 text-center">Calls</th>
                        <th className="px-3.5 py-2.5">Joined</th>
                        <th className="px-3.5 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5">
                            <div className="font-bold text-slate-900">
                              {u.name}{' '}
                              {u.id === currentUser.id && (
                                <span className="text-[10px] font-semibold text-blue-600">
                                  (You)
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {u.email}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-700">
                            {u.phone}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                u.role === 'admin'
                                  ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {u.role === 'admin' && (
                                <ShieldCheck className="h-3 w-3" />
                              )}
                              {u.role.toUpperCase()}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-bold text-slate-700">
                            {spotsByOwner.get(u.id) ?? 0}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-bold text-slate-700">
                            {callsByUser.get(u.id) ?? 0}
                          </td>
                          <td className="px-3.5 py-2.5 text-[11px] text-slate-500">
                            {new Date(u.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={u.id === currentUser.id}
                              onClick={() => void handleToggleUserRole(u)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                            >
                              {u.role === 'admin' ? 'Set User' : 'Make Admin'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ALL SPOTS TAB */}
          {tab === 'spots' && (
            <div className="space-y-2.5">
              {filteredSpots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
                  No parking spots match your filter.
                </div>
              ) : (
                filteredSpots.map((spot) => (
                  <div
                    key={spot.id}
                    className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {spot.title}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            spot.isAvailable && spot.availableSlots > 0
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {spot.isAvailable && spot.availableSlots > 0
                            ? `Open (${spot.availableSlots}/${spot.totalSlots})`
                            : 'Full'}
                        </span>
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                          {formatPriceLabel(
                            spot.price,
                            spot.currency,
                            spot.pricingUnit
                          )}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {spot.area}
                        {spot.city ? `, ${spot.city}` : ''} • Owner:{' '}
                        <strong className="text-slate-700">{spot.ownerName}</strong> (
                        <span className="font-mono">{spot.contactPhone}</span>)
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectSpotOnMap(spot);
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Locate
                      </button>
                      <button
                        type="button"
                        onClick={() => void onAdminToggleSpot(spot)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {spot.isAvailable ? 'Set Full' : 'Set Open'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onAdminDeleteSpot(spot.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete spot"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* CALL LOGS TAB */}
          {tab === 'calls' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  Direct owner calls triggered by registered members from ParkNear.
                </p>
                <button
                  type="button"
                  onClick={handleExportCallsCsv}
                  disabled={calls.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Calls CSV
                </button>
              </div>

              {filteredCalls.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-xs text-slate-500">
                  No direct calls logged yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Caller</th>
                        <th className="px-3.5 py-2.5">Parking Spot</th>
                        <th className="px-3.5 py-2.5">Owner Called</th>
                        <th className="px-3.5 py-2.5">Rate</th>
                        <th className="px-3.5 py-2.5">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredCalls.map((call) => (
                        <tr key={call.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5">
                            <div className="font-bold text-slate-900">
                              {call.callerName}
                            </div>
                            {call.callerPhone && (
                              <div className="font-mono text-[11px] text-slate-500">
                                {call.callerPhone}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-slate-800">
                              {call.spotTitle}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {call.spotArea}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-slate-800">
                              {call.ownerName}
                            </div>
                            <div className="font-mono text-[11px] text-emerald-700">
                              {call.contactPhone}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 font-bold text-slate-700">
                            {call.priceLabel}
                          </td>
                          <td className="px-3.5 py-2.5 text-[11px] text-slate-500">
                            {new Date(call.calledAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* DATABASE / SUPABASE SETUP TAB */}
          {tab === 'database' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <form onSubmit={handleSaveCloudConfig} className="space-y-3.5">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Database className="h-4 w-4 text-blue-600" />
                    Centralized PostgreSQL via Supabase (Free Tier)
                  </div>
                  <p className="mt-1 text-blue-800/90">
                    Connect a free Supabase project so all registered users,
                    parking listings, and call logs sync live across every phone
                    and computer on GitHub Pages.
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={cloud.enabled}
                    onChange={(e) =>
                      setCloud({ ...cloud, enabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Enable Supabase PostgreSQL Sync
                </label>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    value={cloud.supabaseUrl}
                    onChange={(e) =>
                      setCloud({ ...cloud, supabaseUrl: e.target.value })
                    }
                    placeholder="https://xyzcompany.supabase.co"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Supabase Anon Public Key
                  </label>
                  <input
                    type="password"
                    value={cloud.supabaseAnonKey}
                    onChange={(e) =>
                      setCloud({ ...cloud, supabaseAnonKey: e.target.value })
                    }
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    Save &amp; Connect
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTestCloud()}
                    disabled={testingCloud}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {testingCloud ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    Test Tables
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePushLocalToCloud()}
                    disabled={syncingCloud || !cloud.supabaseUrl || !cloud.supabaseAnonKey}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                  >
                    {syncingCloud ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="h-3.5 w-3.5" />
                    )}
                    Push Local Data to Cloud
                  </button>
                </div>

                {health && (
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      health.connected
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      {health.connected ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                      )}
                      {health.message}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                      {(['app_users', 'parking_spots', 'call_logs'] as const).map(
                        (tbl) => (
                          <span
                            key={tbl}
                            className={`rounded-md px-2 py-0.5 ${
                              health.tables[tbl]
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {health.tables[tbl] ? '✓' : '✗'} {tbl}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                )}

                {syncNotice && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
                    {syncNotice}
                  </div>
                )}
              </form>

              {/* SQL Setup Guide */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Step 1: Run SQL in Supabase SQL Editor
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySql()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedSql ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy SQL
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-64 overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                  {SUPABASE_SQL_SNIPPET}
                </pre>
                <p className="text-[11px] text-slate-500">
                  <strong>Tip for GitHub Pages:</strong> Add{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono">
                    VITE_SUPABASE_URL
                  </code>{' '}
                  and{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono">
                    VITE_SUPABASE_ANON_KEY
                  </code>{' '}
                  in GitHub Repo → <strong>Settings → Secrets → Actions</strong>{' '}
                  so every visitor connects automatically!
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
