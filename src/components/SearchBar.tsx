import {
  ArrowUpDown,
  Bike,
  Car,
  CheckCircle2,
  Crosshair,
  Loader2,
  Search,
  SlidersHorizontal,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Amenity, SearchFilters, SortOption, VehicleType } from '../types';
import { ALL_AMENITIES, AMENITY_LABELS, VEHICLE_LABELS } from '../utils/labels';

interface SearchBarProps {
  filters: SearchFilters;
  onChangeFilters: (next: SearchFilters) => void;
  onGeocodeSearch: (query: string) => Promise<void>;
  onUseNearMe: () => void;
  isLocating: boolean;
  isGeocoding: boolean;
  activeAreaBadge: string | null;
  onClearAreaAnchor: () => void;
  quickAreas: string[];
}

const VEHICLE_ICONS: Record<VehicleType, typeof Car> = {
  car: Car,
  bike: Bike,
  suv: Truck,
  ev: Zap,
};

export function SearchBar({
  filters,
  onChangeFilters,
  onGeocodeSearch,
  onUseNearMe,
  isLocating,
  isGeocoding,
  activeAreaBadge,
  onClearAreaAnchor,
  quickAreas,
}: SearchBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (filters.query.trim()) {
      await onGeocodeSearch(filters.query.trim());
    }
  };

  const toggleAmenity = (amenity: Amenity) => {
    const exists = filters.amenities.includes(amenity);
    onChangeFilters({
      ...filters,
      amenities: exists
        ? filters.amenities.filter((a) => a !== amenity)
        : [...filters.amenities, amenity],
    });
  };

  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1440px] space-y-3 px-4 py-3.5 sm:px-6">
        {/* Search Input + Near Me */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) =>
                onChangeFilters({ ...filters, query: e.target.value })
              }
              placeholder="Search area, locality, metro, landmark, or city (e.g. Connaught Place, Koramangala, Bandra)..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2.5 pl-10 pr-24 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {filters.query && (
              <button
                type="button"
                onClick={() => {
                  onChangeFilters({ ...filters, query: '' });
                  onClearAreaAnchor();
                }}
                className="absolute right-20 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={isGeocoding}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {isGeocoding ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                'Search'
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onUseNearMe}
              disabled={isLocating}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-60 sm:flex-initial cursor-pointer"
            >
              {isLocating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crosshair className="h-4 w-4" />
              )}
              <span>Near Me</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer ${
                showAdvanced || filters.amenities.length > 0 || filters.maxPrice !== null
                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Filters</span>
              {(filters.amenities.length > 0 || filters.maxPrice !== null) && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                  {filters.amenities.length + (filters.maxPrice !== null ? 1 : 0)}
                </span>
              )}
            </button>
          </div>
        </form>

        {/* Filter Bar: Vehicle Types + Availability + Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, vehicleType: 'all' })}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                filters.vehicleType === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Vehicles
            </button>
            {(['car', 'bike', 'suv', 'ev'] as VehicleType[]).map((vType) => {
              const Icon = VEHICLE_ICONS[vType];
              const active = filters.vehicleType === vType;
              return (
                <button
                  key={vType}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      vehicleType: active ? 'all' : vType,
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {VEHICLE_LABELS[vType]}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  onlyAvailable: !filters.onlyAvailable,
                })
              }
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                filters.onlyAvailable
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Available Now
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeAreaBadge && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
                Near: {activeAreaBadge}
                <button
                  type="button"
                  onClick={onClearAreaAnchor}
                  className="ml-0.5 rounded-full hover:bg-blue-200/70 cursor-pointer"
                  aria-label="Clear location anchor"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={filters.sortBy}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    sortBy: e.target.value as SortOption,
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="nearest">Nearest First</option>
                <option value="price_low">Lowest Price</option>
                <option value="price_high">Highest Price</option>
                <option value="newest">Newest Added</option>
              </select>
            </label>
          </div>
        </div>

        {/* Popular Area Quick Chips */}
        {!filters.query && quickAreas.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-medium text-slate-400">Popular areas:</span>
            {quickAreas.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => {
                  onChangeFilters({ ...filters, query: area });
                  void onGeocodeSearch(area);
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
              >
                {area}
              </button>
            ))}
          </div>
        )}

        {/* Collapsible Advanced Filters */}
        {showAdvanced && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-slate-600">
                Amenities:
              </span>
              {ALL_AMENITIES.map((amenity) => {
                const selected = filters.amenities.includes(amenity);
                return (
                  <button
                    key={amenity}
                    type="button"
                    onClick={() => toggleAmenity(amenity)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {AMENITY_LABELS[amenity]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">
                Max Price:
              </label>
              <input
                type="number"
                min={0}
                placeholder="Any"
                value={filters.maxPrice ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onChangeFilters({
                    ...filters,
                    maxPrice: val ? Math.max(0, Number(val)) : null,
                  });
                }}
                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
              />
              {(filters.amenities.length > 0 || filters.maxPrice !== null) && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      amenities: [],
                      maxPrice: null,
                    })
                  }
                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
