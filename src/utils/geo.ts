import type { CurrencySymbol, GeoPoint, PricingUnit } from '../types';

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates the great-circle distance in kilometers between two coordinates.
 */
export function calculateDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_KM * c;
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(10, Math.round((km * 1000) / 10) * 10);
    return `${meters} m away`;
  }
  if (km < 10) {
    return `${km.toFixed(1)} km away`;
  }
  return `${Math.round(km)} km away`;
}

/**
 * Masks a phone number for unregistered guests so the contact cannot be read
 * or dialed before signing up.
 */
export function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 4) {
    return '•••• ••••';
  }
  const lastTwo = digits.slice(-2);
  const prefix = trimmed.startsWith('+')
    ? `${trimmed.slice(0, Math.min(3, trimmed.indexOf(' ') > 0 ? trimmed.indexOf(' ') : 3))} `
    : '';
  return `${prefix}•••• •••• ${lastTwo}`;
}

/**
 * Normalizes a phone string into a valid tel: URI href.
 */
export function toTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}

/**
 * Normalizes a phone string into a WhatsApp click-to-chat URL.
 */
export function toWhatsAppHref(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function formatPriceLabel(
  price: number,
  currency: CurrencySymbol,
  unit: PricingUnit
): string {
  const unitShort = unit === 'hour' ? 'hr' : unit === 'day' ? 'day' : 'mo';
  return `${currency}${price}/${unitShort}`;
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  displayName: string;
  area: string;
  city: string;
}

/**
 * Geocodes a free-text area or address using OpenStreetMap Nominatim.
 */
export async function geocodeLocation(query: string): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
      address?: Record<string, string>;
    }>;
    if (!data.length) return null;

    const first = data[0];
    const addr = first.address ?? {};
    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.quarter ||
      addr.road ||
      addr.town ||
      trimmed;
    const city =
      addr.city || addr.state_district || addr.county || addr.state || '';

    return {
      lat: parseFloat(first.lat),
      lng: parseFloat(first.lon),
      displayName: first.display_name,
      area,
      city,
    };
  } catch {
    return null;
  }
}

/**
 * Reverse-geocodes coordinates into a human-friendly area & address.
 */
export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ area: string; city: string; address: string } | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${lat}&lon=${lng}`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      display_name?: string;
      address?: Record<string, string>;
    };
    const addr = data.address ?? {};
    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.quarter ||
      addr.road ||
      addr.town ||
      'Nearby Area';
    const city =
      addr.city || addr.state_district || addr.county || addr.state || '';
    return {
      area,
      city,
      address: data.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    };
  } catch {
    return null;
  }
}
