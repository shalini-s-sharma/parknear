import { beforeEach, describe, expect, it } from 'vitest';
import { SEED_PARKING_SPOTS } from '../data/seedSpots';
import {
  addParkingSpot,
  deleteParkingSpot,
  getCurrentUser,
  getUserCallHistory,
  loadLocalSpots,
  loginUser,
  logPortalCall,
  logoutUser,
  registerUser,
  updateParkingSpot,
} from '../services/storage';
import {
  calculateDistanceKm,
  formatDistance,
  formatPriceLabel,
  maskPhoneNumber,
  toTelHref,
} from '../utils/geo';
import { filterAndSortSpots } from '../utils/search';

// Minimal localStorage polyfill for Node test environment
function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
});

describe('Phone masking & direct calling helpers', () => {
  it('masks contact numbers for unregistered guests while keeping format recognizable', () => {
    const masked = maskPhoneNumber('+91 98112 45678');
    expect(masked).not.toContain('98112');
    expect(masked).toContain('••••');
    expect(masked.endsWith('78')).toBe(true);
  });

  it('builds a valid tel: URI for direct portal calls', () => {
    expect(toTelHref('+91 98112 45678')).toBe('tel:+919811245678');
  });

  it('formats prices cleanly across units', () => {
    expect(formatPriceLabel(50, '₹', 'hour')).toBe('₹50/hr');
    expect(formatPriceLabel(250, '₹', 'day')).toBe('₹250/day');
    expect(formatPriceLabel(3000, '₹', 'month')).toBe('₹3000/mo');
  });
});

describe('Geospatial distance & area search', () => {
  it('computes accurate Haversine distance and formats meters/km', () => {
    // Connaught Place to Sector 18 Noida (~12.5 km)
    const km = calculateDistanceKm(
      { lat: 28.6328, lng: 77.2197 },
      { lat: 28.5706, lng: 77.3261 }
    );
    expect(km).toBeGreaterThan(10);
    expect(km).toBeLessThan(15);
    expect(formatDistance(0.35)).toBe('350 m away');
    expect(formatDistance(2.44)).toBe('2.4 km away');
  });

  it('filters parking spots by searched area and vehicle type', () => {
    const results = filterAndSortSpots(
      SEED_PARKING_SPOTS,
      {
        query: 'Koramangala',
        vehicleType: 'car',
        onlyAvailable: true,
        amenities: [],
        sortBy: 'nearest',
        maxPrice: null,
      },
      null
    );
    expect(results.length).toBe(1);
    expect(results[0].area).toContain('Koramangala');
  });

  it('sorts spots by nearest distance when an anchor is provided', () => {
    const blrCenter = { lat: 12.935, lng: 77.624 };
    const results = filterAndSortSpots(
      SEED_PARKING_SPOTS,
      {
        query: '',
        vehicleType: 'all',
        onlyAvailable: false,
        amenities: [],
        sortBy: 'nearest',
        maxPrice: null,
      },
      blrCenter
    );
    expect(results[0].city).toBe('Bengaluru');
    expect(results[0].distanceKm).not.toBeNull();
    expect(results[0].distanceKm!).toBeLessThan(1);
  });
});

describe('Registration, listing creation & call logging flow', () => {
  it('registers a user, authenticates them, and rejects duplicate emails', async () => {
    const user = await registerUser({
      name: 'Shalini Sharma',
      email: 'shalini@example.com',
      phone: '+91 98100 11223',
      password: 'password123',
    });

    expect(getCurrentUser()?.id).toBe(user.id);

    logoutUser();
    expect(getCurrentUser()).toBeNull();

    const signedIn = await loginUser('shalini@example.com', 'password123');
    expect(signedIn.id).toBe(user.id);

    await expect(
      registerUser({
        name: 'Duplicate',
        email: 'shalini@example.com',
        phone: '+91 98100 99999',
        password: 'password123',
      })
    ).rejects.toThrow(/already exists/i);
  });

  it('lets a registered user publish, update, call, and delete a parking spot', async () => {
    const owner = await registerUser({
      name: 'Owner Test',
      email: 'owner@example.com',
      phone: '+91 99999 88888',
      password: 'secretpassword',
    });

    const created = await addParkingSpot({
      ownerId: owner.id,
      ownerName: owner.name,
      contactPhone: owner.phone,
      title: 'Private Driveway near Market',
      area: 'Lajpat Nagar',
      city: 'New Delhi',
      address: 'Block K, Lajpat Nagar II, New Delhi',
      lat: 28.5677,
      lng: 77.2433,
      price: 60,
      currency: '₹',
      pricingUnit: 'hour',
      vehicleTypes: ['car', 'bike'],
      totalSlots: 2,
      availableSlots: 2,
      isAvailable: true,
      openHours: '24/7 Access',
      amenities: ['gated', 'cctv'],
      notes: 'Call 5 mins prior',
    });

    expect(loadLocalSpots().some((s) => s.id === created.id)).toBe(true);

    const toggled = await updateParkingSpot(created.id, owner.id, {
      isAvailable: false,
      availableSlots: 0,
    });
    expect(toggled.isAvailable).toBe(false);

    logPortalCall(owner.id, created, '₹60/hr');
    const history = getUserCallHistory(owner.id);
    expect(history.length).toBe(1);
    expect(history[0].contactPhone).toBe('+91 99999 88888');

    await deleteParkingSpot(created.id, owner.id);
    expect(loadLocalSpots().some((s) => s.id === created.id)).toBe(false);
  });
});
