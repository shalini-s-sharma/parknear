import {
  Bookmark,
  Check,
  Clock,
  Copy,
  Lock,
  MapPin,
  Navigation,
  PhoneCall,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import type { PublicUser } from '../types';
import {
  formatDistance,
  formatPriceLabel,
  maskPhoneNumber,
} from '../utils/geo';
import { AMENITY_LABELS, VEHICLE_LABELS } from '../utils/labels';
import type { ParkingSpotWithDistance } from '../utils/search';

interface ParkingCardProps {
  spot: ParkingSpotWithDistance;
  user: PublicUser | null;
  isSelected: boolean;
  isSaved: boolean;
  onSelect: () => void;
  onRequireAuthToCall: (spot: ParkingSpotWithDistance) => void;
  onCallSpot: (spot: ParkingSpotWithDistance) => void;
  onToggleSave: (spotId: string) => void;
}

export function ParkingCard({
  spot,
  user,
  isSelected,
  isSaved,
  onSelect,
  onRequireAuthToCall,
  onCallSpot,
  onToggleSave,
}: ParkingCardProps) {
  const [copied, setCopied] = useState(false);

  const isAvailable = spot.isAvailable && spot.availableSlots > 0;
  const priceLabel = formatPriceLabel(spot.price, spot.currency, spot.pricingUnit);
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`;

  const handleCopyPhone = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    try {
      await navigator.clipboard.writeText(spot.contactPhone);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <article
      id={`spot-card-${spot.id}`}
      onClick={onSelect}
      className={`group relative cursor-pointer rounded-2xl border bg-white p-4 transition-all ${
        isSelected
          ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-md'
          : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
      }`}
    >
      {/* Optional spot photo */}
      {spot.imageUrl && (
        <div className="mb-3 h-36 w-full overflow-hidden rounded-xl bg-slate-100">
          <img
            src={spot.imageUrl}
            alt={spot.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        </div>
      )}

      {/* Top Row: Status + Distance + Price + Save */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              isAvailable
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isAvailable ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {isAvailable
              ? `Available • ${spot.availableSlots}/${spot.totalSlots} slots`
              : 'Currently Full'}
          </span>

          {spot.distanceKm !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
              <Navigation className="h-3 w-3" />
              {formatDistance(spot.distanceKm)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="rounded-xl bg-slate-900 px-2.5 py-1 text-right text-sm font-extrabold text-white">
            {priceLabel}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(spot.id);
            }}
            title={isSaved ? 'Remove from saved' : 'Save parking spot'}
            className={`rounded-lg border p-1.5 transition cursor-pointer ${
              isSaved
                ? 'border-blue-200 bg-blue-50 text-blue-600'
                : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50 hover:text-slate-600'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Title & Location */}
      <div className="mt-2.5">
        <h3 className="text-base font-bold leading-snug text-slate-900">
          {spot.title}
        </h3>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
          <span>
            <strong className="font-semibold text-slate-800">{spot.area}</strong>
            {spot.city ? `, ${spot.city}` : ''} — {spot.address}
          </span>
        </p>
      </div>

      {/* Meta: Vehicles, Hours & Amenities */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {spot.vehicleTypes.map((v) => (
          <span
            key={v}
            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
          >
            {VEHICLE_LABELS[v]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
          <Clock className="h-3 w-3 text-slate-400" />
          {spot.openHours}
        </span>
      </div>

      {spot.amenities.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {spot.amenities.map((amenity) => (
            <span
              key={amenity}
              className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
            >
              {AMENITY_LABELS[amenity]}
            </span>
          ))}
        </div>
      )}

      {spot.notes && (
        <p className="mt-2.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
          “{spot.notes}”
        </p>
      )}

      {/* Owner & Registration-Gated Contact + Direct Call */}
      <div className="mt-3.5 border-t border-slate-100 pt-3">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <UserCheck className="h-3.5 w-3.5 text-slate-400" />
            Listed by <strong className="font-semibold">{spot.ownerName}</strong>
          </span>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
          >
            Directions
          </a>
        </div>

        {user ? (
          <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Owner Contact Unlocked
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="truncate font-mono text-sm font-bold text-slate-900">
                  {spot.contactPhone}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  title="Copy phone number"
                  className="rounded-md p-1 text-slate-500 hover:bg-emerald-100 hover:text-emerald-800 cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCallSpot(spot);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.98] cursor-pointer"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Call Directly
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
                <Lock className="h-3.5 w-3.5" />
                Contact Protected
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold tracking-wide text-slate-700">
                {maskPhoneNumber(spot.contactPhone)}
              </div>
              <p className="text-[11px] text-amber-900/80">
                Register free to reveal number &amp; call directly
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequireAuthToCall(spot);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              Register to View &amp; Call
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
