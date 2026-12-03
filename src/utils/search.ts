import type { GeoPoint, ParkingSpot, SearchFilters } from '../types';
import { calculateDistanceKm } from './geo';

export interface ParkingSpotWithDistance extends ParkingSpot {
  distanceKm: number | null;
}

/**
 * Normalizes price to an approximate hourly value for fair cross-unit sorting.
 */
function normalizedHourlyPrice(spot: ParkingSpot): number {
  if (spot.pricingUnit === 'hour') return spot.price;
  if (spot.pricingUnit === 'day') return spot.price / 8;
  return spot.price / 180;
}

/**
 * Filters and sorts parking spots by area query, vehicle type, amenities,
 * availability, max price, and proximity to the active map/GPS anchor.
 */
export function filterAndSortSpots(
  spots: ParkingSpot[],
  filters: SearchFilters,
  anchor: GeoPoint | null,
  options?: { geoRadiusKm?: number }
): ParkingSpotWithDistance[] {
  const query = filters.query.trim().toLowerCase();
  const queryTokens = query ? query.split(/\s+/).filter(Boolean) : [];

  const withDistance: ParkingSpotWithDistance[] = spots.map((spot) => ({
    ...spot,
    distanceKm: anchor
      ? calculateDistanceKm(anchor, { lat: spot.lat, lng: spot.lng })
      : null,
  }));

  const filtered = withDistance.filter((spot) => {
    if (filters.onlyAvailable && (!spot.isAvailable || spot.availableSlots <= 0)) {
      return false;
    }

    if (
      filters.vehicleType !== 'all' &&
      !spot.vehicleTypes.includes(filters.vehicleType)
    ) {
      return false;
    }

    if (
      filters.amenities.length > 0 &&
      !filters.amenities.every((am) => spot.amenities.includes(am))
    ) {
      return false;
    }

    if (filters.maxPrice !== null && spot.price > filters.maxPrice) {
      return false;
    }

    if (queryTokens.length > 0) {
      const haystack = [
        spot.title,
        spot.area,
        spot.city,
        spot.address,
        spot.ownerName,
        spot.notes ?? '',
      ]
        .join(' ')
        .toLowerCase();

      const textMatches = queryTokens.every((token) => haystack.includes(token));
      const radiusKm = options?.geoRadiusKm ?? 25;
      const nearbyMatch =
        anchor !== null &&
        spot.distanceKm !== null &&
        spot.distanceKm <= radiusKm;

      if (!textMatches && !nearbyMatch) {
        return false;
      }
    }

    return true;
  });

  filtered.sort((a, b) => {
    // Always prioritize available spots slightly unless sorting purely by price/newest
    if (filters.sortBy === 'nearest') {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    }
    if (filters.sortBy === 'price_low') {
      return normalizedHourlyPrice(a) - normalizedHourlyPrice(b);
    }
    if (filters.sortBy === 'price_high') {
      return normalizedHourlyPrice(b) - normalizedHourlyPrice(a);
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  return filtered;
}
