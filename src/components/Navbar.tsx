import {
  Cloud,
  LogOut,
  MapPin,
  PlusCircle,
  Shield,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { PublicUser } from '../types';

interface NavbarProps {
  user: PublicUser | null;
  totalSpots: number;
  cloudConnected: boolean;
  onOpenAddSpot: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenAccount: (tab?: 'listings' | 'calls' | 'saved' | 'cloud') => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export function Navbar({
  user,
  totalSpots,
  cloudConnected,
  onOpenAddSpot,
  onOpenAuth,
  onOpenAccount,
  onOpenAdmin,
  onLogout,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                ParkNear
              </span>
              <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:inline-flex">
                {totalSpots} spots live
              </span>
              {cloudConnected && (
                <span
                  title="Synced with Supabase Cloud"
                  className="hidden items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200 md:inline-flex"
                >
                  <Cloud className="h-3 w-3" /> Cloud
                </span>
              )}
            </div>
            <p className="hidden text-xs text-slate-500 sm:block">
              Find nearby parking &amp; call owners directly
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenAddSpot}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98] cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            <span className="hidden sm:inline">List Your Parking</span>
            <span className="sm:hidden">List Spot</span>
          </button>

          {user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 cursor-pointer"
                >
                  <Shield className="h-3.5 w-3.5 text-blue-400" />
                  <span className="hidden sm:inline">Admin</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAccount('listings')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-[120px] truncate md:inline">
                  {user.name}
                </span>
                <ShieldCheck
                  className="h-4 w-4 text-emerald-600"
                  aria-label="Verified registered member"
                />
              </button>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="hidden items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 sm:inline-flex cursor-pointer"
              >
                <UserIcon className="h-4 w-4" />
                Register Free
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
