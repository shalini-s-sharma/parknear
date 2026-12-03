import { beforeEach, describe, expect, it } from 'vitest';
import { SEED_PARKING_SPOTS } from '../data/seedSpots';
import {
  addParkingSpot,
  buildCsv,
  deleteParkingSpot,
  getCurrentUser,
  getUserCallHistory,
  loadAllCallLogs,
  loadAllUsers,
  loadLocalSpots,
  loginUser,
  logPortalCall,
  logoutUser,
  registerUser,
  unlockAdminWithPasscode,
  updateParkingSpot,
  updateUserRole,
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

describe('Registration, listing creation, call logging & admin controls', () => {
  it('registers first user as admin, subsequent users as standard user, and rejects duplicates', async () => {
    const first = await registerUser({
      name: 'Shalini Sharma',
      email: 'shalini@example.com',
      phone: '+91 98100 11223',
      password: 'password123',
    });
    expect(first.role).toBe('admin');
    expect(getCurrentUser()?.id).toBe(first.id);

    logoutUser();
    expect(getCurrentUser()).toBeNull();

    const second = await registerUser({
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      phone: '+91 98100 44556',
      password: 'password123',
    });
    expect(second.role).toBe('user');

    const signedIn = await loginUser('shalini@example.com', 'password123');
    expect(signedIn.id).toBe(first.id);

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

    logPortalCall(owner, created, '₹60/hr');
    const history = getUserCallHistory(owner.id);
    expect(history.length).toBe(1);
    expect(history[0].contactPhone).toBe('+91 99999 88888');
    expect(history[0].callerName).toBe('Owner Test');

    await deleteParkingSpot(created.id, owner.id);
    expect(loadLocalSpots().some((s) => s.id === created.id)).toBe(false);
  });

  it('supports admin user directory, role updates, passcode unlock, spot moderation & CSV export', async () => {
    const admin = await registerUser({
      name: 'Portal Admin',
      email: 'admin@example.com',
      phone: '+91 98000 11111',
      password: 'password123',
    });
    const member = await registerUser({
      name: 'Regular Member',
      email: 'member@example.com',
      phone: '+91 98000 22222',
      password: 'password123',
    });

    const spot = await addParkingSpot({
      ownerId: member.id,
      ownerName: member.name,
      contactPhone: member.phone,
      title: 'Member Parking Spot',
      area: 'Saket',
      city: 'New Delhi',
      address: 'Select Citywalk Lane, Saket',
      lat: 28.5286,
      lng: 77.2193,
      price: 50,
      currency: '₹',
      pricingUnit: 'hour',
      vehicleTypes: ['car'],
      totalSlots: 1,
      availableSlots: 1,
      isAvailable: true,
      openHours: '24/7 Access',
      amenities: ['covered'],
    });

    logPortalCall(admin, spot, '₹50/hr');

    const { users } = await loadAllUsers();
    expect(users.length).toBe(2);
    expect((users[0] as unknown as Record<string, unknown>).passwordHash).toBeUndefined();

    const { calls } = await loadAllCallLogs();
    expect(calls.length).toBe(1);
    expect(calls[0].callerName).toBe('Portal Admin');

    // Admin can moderate another user's spot
    await updateParkingSpot(
      spot.id,
      admin.id,
      { isAvailable: false, availableSlots: 0 },
      { isAdmin: true }
    );
    expect(loadLocalSpots().find((s) => s.id === spot.id)?.isAvailable).toBe(false);

    // Passcode unlock & role updates
    await expect(unlockAdminWithPasscode(member.id, 'wrong')).rejects.toThrow(/invalid/i);
    const unlocked = await unlockAdminWithPasscode(member.id, 'admin123');
    expect(unlocked.role).toBe('admin');
    const demoted = await updateUserRole(member.id, 'user');
    expect(demoted.role).toBe('user');

    // CSV export
    const csv = buildCsv(['Name', 'Note'], [['Shalini', 'Area, "Delhi"']]);
    expect(csv).toBe('Name,Note\nShalini,"Area, ""Delhi"""');
  });
});
