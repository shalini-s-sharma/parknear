import { SEED_PARKING_SPOTS } from '../data/seedSpots';
import type {
  CallRecord,
  CloudConfig,
  ParkingSpot,
  PublicUser,
  User,
} from '../types';
import { generateId, hashPassword } from '../utils/crypto';
import { isValidPhone } from '../utils/geo';

const KEYS = {
  USERS: 'parknear_users_v1',
  SESSION: 'parknear_session_v1',
  SPOTS: 'parknear_spots_v1',
  CALLS: 'parknear_calls_v1',
  SAVED: 'parknear_saved_v1',
  CLOUD: 'parknear_cloud_v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    createdAt: user.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Cloud Sync Config (Optional Supabase REST integration)
// ---------------------------------------------------------------------------

export function getCloudConfig(): CloudConfig {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  const stored = readJson<CloudConfig | null>(KEYS.CLOUD, null);
  if (stored) return stored;

  if (envUrl && envKey) {
    return {
      enabled: true,
      supabaseUrl: envUrl.replace(/\/$/, ''),
      supabaseAnonKey: envKey,
    };
  }

  return {
    enabled: false,
    supabaseUrl: '',
    supabaseAnonKey: '',
  };
}

export function saveCloudConfig(config: CloudConfig): void {
  writeJson(KEYS.CLOUD, {
    ...config,
    supabaseUrl: config.supabaseUrl.trim().replace(/\/$/, ''),
    supabaseAnonKey: config.supabaseAnonKey.trim(),
  });
}

async function fetchCloudSpots(config: CloudConfig): Promise<ParkingSpot[] | null> {
  if (!config.enabled || !config.supabaseUrl || !config.supabaseAnonKey) {
    return null;
  }
  try {
    const res = await fetch(
      `${config.supabaseUrl}/rest/v1/parking_spots?select=*&order=created_at.desc`,
      {
        headers: {
          apikey: config.supabaseAnonKey,
          Authorization: `Bearer ${config.supabaseAnonKey}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      ownerId: String(r.owner_id),
      ownerName: String(r.owner_name),
      contactPhone: String(r.contact_phone),
      title: String(r.title),
      area: String(r.area),
      city: String(r.city ?? ''),
      address: String(r.address),
      lat: Number(r.lat),
      lng: Number(r.lng),
      price: Number(r.price),
      currency: (r.currency as ParkingSpot['currency']) || '₹',
      pricingUnit: (r.pricing_unit as ParkingSpot['pricingUnit']) || 'hour',
      vehicleTypes: (r.vehicle_types as ParkingSpot['vehicleTypes']) || ['car'],
      totalSlots: Number(r.total_slots ?? 1),
      availableSlots: Number(r.available_slots ?? 1),
      isAvailable: Boolean(r.is_available),
      openHours: String(r.open_hours ?? '24/7 Access'),
      amenities: (r.amenities as ParkingSpot['amenities']) || [],
      notes: r.notes ? String(r.notes) : undefined,
      imageUrl: r.image_url ? String(r.image_url) : undefined,
      createdAt: String(r.created_at ?? new Date().toISOString()),
      updatedAt: String(r.updated_at ?? new Date().toISOString()),
    }));
  } catch {
    return null;
  }
}

async function upsertCloudSpot(config: CloudConfig, spot: ParkingSpot): Promise<void> {
  if (!config.enabled || !config.supabaseUrl || !config.supabaseAnonKey) return;
  try {
    await fetch(`${config.supabaseUrl}/rest/v1/parking_spots`, {
      method: 'POST',
      headers: {
        apikey: config.supabaseAnonKey,
        Authorization: `Bearer ${config.supabaseAnonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        id: spot.id,
        owner_id: spot.ownerId,
        owner_name: spot.ownerName,
        contact_phone: spot.contactPhone,
        title: spot.title,
        area: spot.area,
        city: spot.city,
        address: spot.address,
        lat: spot.lat,
        lng: spot.lng,
        price: spot.price,
        currency: spot.currency,
        pricing_unit: spot.pricingUnit,
        vehicle_types: spot.vehicleTypes,
        total_slots: spot.totalSlots,
        available_slots: spot.availableSlots,
        is_available: spot.isAvailable,
        open_hours: spot.openHours,
        amenities: spot.amenities,
        notes: spot.notes ?? null,
        image_url: spot.imageUrl ?? null,
        created_at: spot.createdAt,
        updated_at: spot.updatedAt,
      }),
    });
  } catch {
    // Graceful fallback: local state remains intact
  }
}

async function deleteCloudSpot(config: CloudConfig, spotId: string): Promise<void> {
  if (!config.enabled || !config.supabaseUrl || !config.supabaseAnonKey) return;
  try {
    await fetch(
      `${config.supabaseUrl}/rest/v1/parking_spots?id=eq.${encodeURIComponent(spotId)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: config.supabaseAnonKey,
          Authorization: `Bearer ${config.supabaseAnonKey}`,
        },
      }
    );
  } catch {
    // Graceful fallback
  }
}

// ---------------------------------------------------------------------------
// Authentication & User Accounts
// ---------------------------------------------------------------------------

export function getCurrentUser(): PublicUser | null {
  const sessionId = localStorage.getItem(KEYS.SESSION);
  if (!sessionId) return null;
  const users = readJson<User[]>(KEYS.USERS, []);
  const found = users.find((u) => u.id === sessionId);
  return found ? toPublicUser(found) : null;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export async function registerUser(input: RegisterInput): Promise<PublicUser> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const password = input.password;

  if (name.length < 2) {
    throw new Error('Please enter your full name (at least 2 characters).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!isValidPhone(phone)) {
    throw new Error('Please enter a valid 10–15 digit phone number.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const users = readJson<User[]>(KEYS.USERS, []);
  const normalizedDigits = phone.replace(/\D/g, '');

  if (users.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('An account with this email already exists. Please sign in.');
  }
  if (users.some((u) => u.phone.replace(/\D/g, '') === normalizedDigits)) {
    throw new Error('An account with this phone number already exists. Please sign in.');
  }

  const id = generateId('usr');
  const passwordHash = await hashPassword(password, email);
  const newUser: User = {
    id,
    name,
    email,
    phone,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  writeJson(KEYS.USERS, [...users, newUser]);
  localStorage.setItem(KEYS.SESSION, newUser.id);
  return toPublicUser(newUser);
}

export async function loginUser(
  identifier: string,
  password: string
): Promise<PublicUser> {
  const clean = identifier.trim().toLowerCase();
  const digits = identifier.replace(/\D/g, '');
  if (!clean || !password) {
    throw new Error('Please enter your email/phone and password.');
  }

  const users = readJson<User[]>(KEYS.USERS, []);
  const user = users.find(
    (u) =>
      u.email.toLowerCase() === clean ||
      (digits.length >= 10 && u.phone.replace(/\D/g, '') === digits)
  );

  if (!user) {
    throw new Error('No account found with that email or phone number.');
  }

  const candidateHash = await hashPassword(password, user.email);
  if (candidateHash !== user.passwordHash) {
    throw new Error('Incorrect password. Please try again.');
  }

  localStorage.setItem(KEYS.SESSION, user.id);
  return toPublicUser(user);
}

export async function loginDemoUser(): Promise<PublicUser> {
  const demoEmail = 'demo@parknear.app';
  const users = readJson<User[]>(KEYS.USERS, []);
  const existing = users.find((u) => u.email === demoEmail);
  if (existing) {
    localStorage.setItem(KEYS.SESSION, existing.id);
    return toPublicUser(existing);
  }
  return registerUser({
    name: 'Aarav Demo',
    email: demoEmail,
    phone: '+91 98765 00001',
    password: 'demo-user-123',
  });
}

export function logoutUser(): void {
  localStorage.removeItem(KEYS.SESSION);
}

// ---------------------------------------------------------------------------
// Parking Spots CRUD
// ---------------------------------------------------------------------------

export function loadLocalSpots(): ParkingSpot[] {
  const existing = readJson<ParkingSpot[] | null>(KEYS.SPOTS, null);
  if (existing && Array.isArray(existing) && existing.length > 0) {
    return existing;
  }
  writeJson(KEYS.SPOTS, SEED_PARKING_SPOTS);
  return SEED_PARKING_SPOTS;
}

export async function loadSpots(): Promise<{
  spots: ParkingSpot[];
  source: 'cloud' | 'local';
}> {
  const config = getCloudConfig();
  if (config.enabled) {
    const cloudSpots = await fetchCloudSpots(config);
    if (cloudSpots) {
      const merged = cloudSpots.length > 0 ? cloudSpots : loadLocalSpots();
      writeJson(KEYS.SPOTS, merged);
      return { spots: merged, source: 'cloud' };
    }
  }
  return { spots: loadLocalSpots(), source: 'local' };
}

export type NewSpotInput = Omit<ParkingSpot, 'id' | 'createdAt' | 'updatedAt'>;

export async function addParkingSpot(input: NewSpotInput): Promise<ParkingSpot> {
  if (!input.title.trim()) throw new Error('Parking spot title is required.');
  if (!input.area.trim()) throw new Error('Area / locality is required.');
  if (!input.address.trim()) throw new Error('Full address is required.');
  if (!Number.isFinite(input.price) || input.price <= 0) {
    throw new Error('Please enter a valid positive parking amount.');
  }
  if (!isValidPhone(input.contactPhone)) {
    throw new Error('Please enter a valid 10–15 digit contact number.');
  }

  const now = new Date().toISOString();
  const spot: ParkingSpot = {
    ...input,
    id: generateId('spot'),
    title: input.title.trim(),
    area: input.area.trim(),
    city: input.city.trim(),
    address: input.address.trim(),
    ownerName: input.ownerName.trim(),
    contactPhone: input.contactPhone.trim(),
    createdAt: now,
    updatedAt: now,
  };

  const current = loadLocalSpots();
  writeJson(KEYS.SPOTS, [spot, ...current]);
  await upsertCloudSpot(getCloudConfig(), spot);
  return spot;
}

export async function appendMultipleSpots(newSpots: ParkingSpot[]): Promise<ParkingSpot[]> {
  const current = loadLocalSpots();
  const merged = [...newSpots, ...current];
  writeJson(KEYS.SPOTS, merged);
  return merged;
}

export async function updateParkingSpot(
  spotId: string,
  ownerId: string,
  patch: Partial<Omit<ParkingSpot, 'id' | 'ownerId' | 'createdAt'>>
): Promise<ParkingSpot> {
  const current = loadLocalSpots();
  const index = current.findIndex((s) => s.id === spotId);
  if (index === -1) throw new Error('Parking spot not found.');
  if (current[index].ownerId !== ownerId) {
    throw new Error('You can only edit your own parking listings.');
  }

  const updated: ParkingSpot = {
    ...current[index],
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  const next = [...current];
  next[index] = updated;
  writeJson(KEYS.SPOTS, next);
  await upsertCloudSpot(getCloudConfig(), updated);
  return updated;
}

export async function deleteParkingSpot(
  spotId: string,
  ownerId: string
): Promise<void> {
  const current = loadLocalSpots();
  const target = current.find((s) => s.id === spotId);
  if (!target) return;
  if (target.ownerId !== ownerId) {
    throw new Error('You can only delete your own parking listings.');
  }
  writeJson(
    KEYS.SPOTS,
    current.filter((s) => s.id !== spotId)
  );
  await deleteCloudSpot(getCloudConfig(), spotId);
}

// ---------------------------------------------------------------------------
// Call History & Saved Spots
// ---------------------------------------------------------------------------

export function getUserCallHistory(userId: string): CallRecord[] {
  const all = readJson<CallRecord[]>(KEYS.CALLS, []);
  return all
    .filter((c) => c.userId === userId)
    .sort((a, b) => b.calledAt.localeCompare(a.calledAt));
}

export function logPortalCall(
  userId: string,
  spot: ParkingSpot,
  priceLabel: string
): CallRecord {
  const all = readJson<CallRecord[]>(KEYS.CALLS, []);
  const record: CallRecord = {
    id: generateId('call'),
    userId,
    spotId: spot.id,
    spotTitle: spot.title,
    spotArea: `${spot.area}${spot.city ? `, ${spot.city}` : ''}`,
    ownerName: spot.ownerName,
    contactPhone: spot.contactPhone,
    priceLabel,
    calledAt: new Date().toISOString(),
  };
  writeJson(KEYS.CALLS, [record, ...all].slice(0, 100));
  return record;
}

export function getSavedSpotIds(userId: string): string[] {
  const map = readJson<Record<string, string[]>>(KEYS.SAVED, {});
  return map[userId] ?? [];
}

export function toggleSavedSpot(userId: string, spotId: string): string[] {
  const map = readJson<Record<string, string[]>>(KEYS.SAVED, {});
  const list = map[userId] ?? [];
  const next = list.includes(spotId)
    ? list.filter((id) => id !== spotId)
    : [spotId, ...list];
  writeJson(KEYS.SAVED, { ...map, [userId]: next });
  return next;
}
