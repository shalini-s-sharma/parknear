import {
  Bookmark,
  CheckCircle2,
  Cloud,
  Edit3,
  MapPin,
  PhoneCall,
  PlusCircle,
  Power,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  getCloudConfig,
  saveCloudConfig,
  unlockAdminWithPasscode,
} from '../services/storage';
import type { CallRecord, CloudConfig, ParkingSpot, PublicUser } from '../types';
import { formatPriceLabel, toTelHref } from '../utils/geo';

interface AccountModalProps {
  user: PublicUser;
  initialTab: 'listings' | 'calls' | 'saved' | 'cloud';
  allSpots: ParkingSpot[];
  callHistory: CallRecord[];
  savedSpotIds: string[];
  onClose: () => void;
  onAddNewSpot: () => void;
  onEditSpot: (spot: ParkingSpot) => void;
  onToggleAvailability: (spot: ParkingSpot) => Promise<void>;
  onDeleteSpot: (spotId: string) => Promise<void>;
  onSelectSpotOnMap: (spot: ParkingSpot) => void;
  onCallSpot: (spot: ParkingSpot) => void;
  onCloudConfigUpdated: () => Promise<void>;
  onOpenAdmin: () => void;
  onUserUpdated: (user: PublicUser) => void;
}

export function AccountModal({
  user,
  initialTab,
  allSpots,
  callHistory,
  savedSpotIds,
  onClose,
  onAddNewSpot,
  onEditSpot,
  onToggleAvailability,
  onDeleteSpot,
  onSelectSpotOnMap,
  onCallSpot,
  onCloudConfigUpdated,
  onOpenAdmin,
  onUserUpdated,
}: AccountModalProps) {
  const [tab, setTab] = useState<'listings' | 'calls' | 'saved' | 'cloud'>(
    initialTab
  );
  const [cloud, setCloud] = useState<CloudConfig>(() => getCloudConfig());
  const [cloudSavedMsg, setCloudSavedMsg] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  const myListings = allSpots.filter((s) => s.ownerId === user.id);
  const savedSpots = allSpots.filter((s) => savedSpotIds.includes(s.id));

  const handleSaveCloud = async (e: FormEvent) => {
    e.preventDefault();
    saveCloudConfig(cloud);
    setCloudSavedMsg(true);
    await onCloudConfigUpdated();
    setTimeout(() => setCloudSavedMsg(false), 2500);
  };

  const handleUnlockAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    try {
      const promoted = await unlockAdminWithPasscode(user.id, passcode);
      onUserUpdated(promoted);
      onClose();
      onOpenAdmin();
    } catch (err) {
      setPasscodeError(
        err instanceof Error ? err.message : 'Invalid admin passcode.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-600 text-base font-extrabold text-white">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {user.name}
              </h2>
              <p className="text-xs text-slate-500">
                {user.phone} • {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 cursor-pointer"
            aria-label="Close account modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 pt-2 text-xs font-bold">
          {(
            [
              { id: 'listings', label: `My Listings (${myListings.length})` },
              { id: 'calls', label: `Call History (${callHistory.length})` },
              { id: 'saved', label: `Saved (${savedSpots.length})` },
              { id: 'cloud', label: 'Cloud Sync' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'listings' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  Manage parking spaces you have published on ParkNear.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddNewSpot();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5" /> Add Spot
                </button>
              </div>

              {myListings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <MapPin className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-bold text-slate-800">
                    No parking spots listed yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Have an empty driveway, stilt, or basement spot? List it with
                    your rate and phone number so nearby drivers can call you.
                  </p>
                </div>
              ) : (
                myListings.map((spot) => (
                  <div
                    key={spot.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {spot.title}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            spot.isAvailable
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {spot.isAvailable ? 'Available' : 'Marked Full'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {spot.area}
                        {spot.city ? `, ${spot.city}` : ''} •{' '}
                        <strong className="text-slate-700">
                          {formatPriceLabel(
                            spot.price,
                            spot.currency,
                            spot.pricingUnit
                          )}
                        </strong>{' '}
                        • {spot.contactPhone}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onToggleAvailability(spot)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        title="Toggle availability"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {spot.isAvailable ? 'Set Full' : 'Set Open'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditSpot(spot);
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        title="Edit spot"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSpot(spot.id)}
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

          {tab === 'calls' && (
            <div className="space-y-2.5">
              {callHistory.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <PhoneCall className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-bold text-slate-800">
                    No calls made yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    When you call a parking owner directly from ParkNear, it will
                    appear here for quick redialing.
                  </p>
                </div>
              ) : (
                callHistory.map((call) => (
                  <div
                    key={call.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {call.spotTitle}
                      </p>
                      <p className="text-xs text-slate-500">
                        Owner: <strong>{call.ownerName}</strong> ({call.contactPhone}) •{' '}
                        {call.spotArea} • {call.priceLabel}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {new Date(call.calledAt).toLocaleString()}
                      </p>
                    </div>
                    <a
                      href={toTelHref(call.contactPhone)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Call Again
                    </a>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'saved' && (
            <div className="space-y-2.5">
              {savedSpots.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <Bookmark className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-bold text-slate-800">
                    No saved parking spots
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Bookmark daily commute parking spaces to call them with one tap.
                  </p>
                </div>
              ) : (
                savedSpots.map((spot) => (
                  <div
                    key={spot.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {spot.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {spot.area} •{' '}
                        {formatPriceLabel(
                          spot.price,
                          spot.currency,
                          spot.pricingUnit
                        )}{' '}
                        • {spot.contactPhone}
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
                        View on Map
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onCallSpot(spot);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <PhoneCall className="h-3.5 w-3.5" /> Call
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'cloud' && (
            <div>
              <form onSubmit={handleSaveCloud} className="space-y-3.5">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
                <div className="flex items-center gap-1.5 font-bold">
                  <Cloud className="h-4 w-4 text-blue-600" />
                  Optional Multi-Device Cloud Database (Supabase)
                </div>
                <p className="mt-1 text-blue-800/90">
                  ParkNear works out of the box using browser storage. To share
                  live parking spots across all users and devices on GitHub Pages,
                  connect any free Supabase project using the included{' '}
                  <code className="rounded bg-blue-100 px-1 font-mono">
                    supabase-schema.sql
                  </code>
                  .
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={cloud.enabled}
                  onChange={(e) =>
                    setCloud({ ...cloud, enabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Enable Supabase Cloud Sync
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
                  placeholder="https://your-project-id.supabase.co"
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

              <div className="flex items-center justify-between pt-2">
                {cloudSavedMsg ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" /> Sync settings saved!
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Save &amp; Sync Now
                </button>
              </div>
              </form>

              <div className="mt-5 border-t border-slate-200 pt-4">
                {user.role === 'admin' ? (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center gap-2.5">
                      <Shield className="h-5 w-5 text-blue-600" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Admin Dashboard Access Active
                        </p>
                        <p className="text-[11px] text-slate-500">
                          View all registered users, moderate listings, inspect call logs &amp; test PostgreSQL tables.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdmin();
                      }}
                      className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Open Admin
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleUnlockAdmin}
                    className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Shield className="h-4 w-4 text-slate-600" />
                      Unlock Admin Dashboard
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Enter the portal admin passcode (default:{' '}
                      <code className="rounded bg-slate-200 px-1 font-mono">
                        admin123
                      </code>
                      ) to inspect registered users and manage the database.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Admin passcode"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Unlock
                      </button>
                    </div>
                    {passcodeError && (
                      <p className="text-[11px] font-semibold text-rose-600">
                        {passcodeError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
