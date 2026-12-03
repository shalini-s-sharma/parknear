import { SEED_PARKING_SPOTS } from '../data/seedSpots';
import type {
  CallRecord,
  CloudConfig,
  CloudHealthReport,
  ParkingSpot,
  PublicUser,
  User,
  UserRole,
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
    role: user.role ?? 'user',
    createdAt: user.createdAt,
  };
}

function getConfiguredAdminEmail(): string {
  const email = (import.meta.env.VITE_ADMIN_EMAIL as string | undefined) ?? '';
  return email.trim().toLowerCase();
}

export function getAdminPasscode(): string {
  const code = (import.meta.env.VITE_ADMIN_PASSCODE as string | undefined) ?? '';
  return code.trim() || 'admin123';
}

// ---------------------------------------------------------------------------
// Cloud Sync Config & Supabase REST Helpers (Users, Spots, Call Logs)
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

function isCloudActive(config: CloudConfig): boolean {
  return Boolean(config.enabled && config.supabaseUrl && config.supabaseAnonKey);
}

function supabaseHeaders(
  config: CloudConfig,
  extra?: Record<string, string>
): Record<string, string> {
  return {
    apikey: config.supabaseAnonKey,
    Authorization: `Bearer ${config.supabaseAnonKey}`,
    ...extra,
  };
}

function mapCloudUserRow(r: Record<string, unknown>): User {
  return {
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    phone: String(r.phone),
    passwordHash: String(r.password_hash ?? ''),
    role: (r.role === 'admin' ? 'admin' : 'user') as UserRole,
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function mapCloudSpotRow(r: Record<string, unknown>): ParkingSpot {
  return {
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
  };
}

function mapCloudCallRow(r: Record<string, unknown>): CallRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    callerName: String(r.caller_name ?? 'Member'),
    callerPhone: String(r.caller_phone ?? ''),
    spotId: String(r.spot_id),
    spotTitle: String(r.spot_title),
    spotArea: String(r.spot_area ?? ''),
    ownerName: String(r.owner_name),
    contactPhone: String(r.contact_phone),
    priceLabel: String(r.price_label ?? ''),
    calledAt: String(r.called_at ?? new Date().toISOString()),
  };
}

async function fetchCloudUsers(config: CloudConfig): Promise<User[] | null> {
  if (!isCloudActive(config)) return null;
  try {
    const res = await fetch(
      `${config.supabaseUrl}/rest/v1/app_users?select=*&order=created_at.desc`,
      { headers: supabaseHeaders(config) }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    return rows.map(mapCloudUserRow);
  } catch {
    return null;
  }
}

async function upsertCloudUser(config: CloudConfig, user: User): Promise<boolean> {
  if (!isCloudActive(config)) return false;
  try {
    const res = await fetch(`${config.supabaseUrl}/rest/v1/app_users`, {
      method: 'POST',
      headers: supabaseHeaders(config, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      }),
      body: JSON.stringify({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        password_hash: user.passwordHash,
        role: user.role,
        created_at: user.createdAt,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchCloudSpots(config: CloudConfig): Promise<ParkingSpot[] | null> {
  if (!isCloudActive(config)) return null;
  try {
    const res = await fetch(
      `${config.supabaseUrl}/rest/v1/parking_spots?select=*&order=created_at.desc`,
      { headers: supabaseHeaders(config) }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    return rows.map(mapCloudSpotRow);
  } catch {
    return null;
  }
}

async function upsertCloudSpot(config: CloudConfig, spot: ParkingSpot): Promise<boolean> {
  if (!isCloudActive(config)) return false;
  try {
    const res = await fetch(`${config.supabaseUrl}/rest/v1/parking_spots`, {
      method: 'POST',
      headers: supabaseHeaders(config, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      }),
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
    return res.ok;
  } catch {
    return false;
  }
}

async function deleteCloudSpot(config: CloudConfig, spotId: string): Promise<void> {
  if (!isCloudActive(config)) return;
  try {
    await fetch(
      `${config.supabaseUrl}/rest/v1/parking_spots?id=eq.${encodeURIComponent(spotId)}`,
      {
        method: 'DELETE',
        headers: supabaseHeaders(config),
      }
    );
  } catch {
    // Graceful fallback
  }
}

async function fetchCloudCalls(config: CloudConfig): Promise<CallRecord[] | null> {
  if (!isCloudActive(config)) return null;
  try {
    const res = await fetch(
      `${config.supabaseUrl}/rest/v1/call_logs?select=*&order=called_at.desc&limit=200`,
      { headers: supabaseHeaders(config) }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<Record<string, unknown>>;
    return rows.map(mapCloudCallRow);
  } catch {
    return null;
  }
}

async function insertCloudCall(config: CloudConfig, record: CallRecord): Promise<void> {
  if (!isCloudActive(config)) return;
  try {
    await fetch(`${config.supabaseUrl}/rest/v1/call_logs`, {
      method: 'POST',
      headers: supabaseHeaders(config, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      }),
      body: JSON.stringify({
        id: record.id,
        user_id: record.userId,
        caller_name: record.callerName,
        caller_phone: record.callerPhone,
        spot_id: record.spotId,
        spot_title: record.spotTitle,
        spot_area: record.spotArea,
        owner_name: record.ownerName,
        contact_phone: record.contactPhone,
        price_label: record.priceLabel,
        called_at: record.calledAt,
      }),
    });
  } catch {
    // Graceful fallback
  }
}

/**
 * Verifies Supabase connectivity and checks all 3 required PostgreSQL tables.
 */
export async function testCloudConnection(
  config: CloudConfig
): Promise<CloudHealthReport> {
  const cleanConfig: CloudConfig = {
    enabled: true,
    supabaseUrl: config.supabaseUrl.trim().replace(/\/$/, ''),
    supabaseAnonKey: config.supabaseAnonKey.trim(),
  };

  if (!cleanConfig.supabaseUrl || !cleanConfig.supabaseAnonKey) {
    return {
      connected: false,
      tables: { app_users: false, parking_spots: false, call_logs: false },
      message: 'Please enter both your Supabase Project URL and Anon Public Key.',
    };
  }

  const checkTable = async (table: string): Promise<boolean> => {
    try {
      const res = await fetch(
        `${cleanConfig.supabaseUrl}/rest/v1/${table}?select=id&limit=1`,
        { headers: supabaseHeaders(cleanConfig) }
      );
      return res.ok;
    } catch {
      return false;
    }
  };

  const [appUsersOk, spotsOk, callsOk] = await Promise.all([
    checkTable('app_users'),
    checkTable('parking_spots'),
    checkTable('call_logs'),
  ]);

  const allOk = appUsersOk && spotsOk && callsOk;
  return {
    connected: allOk,
    tables: {
      app_users: appUsersOk,
      parking_spots: spotsOk,
      call_logs: callsOk,
    },
    message: allOk
      ? 'Connected! All 3 PostgreSQL tables (app_users, parking_spots, call_logs) are ready.'
      : 'Connection partially failed. Run supabase-schema.sql in Supabase SQL Editor and verify your URL & anon key.',
  };
}

/**
 * Pushes local users, spots, and call logs up to Supabase PostgreSQL so
 * existing local records immediately appear in the cloud database.
 */
export async function syncLocalDataToCloud(): Promise<{
  usersSynced: number;
  spotsSynced: number;
  callsSynced: number;
}> {
  const config = getCloudConfig();
  if (!isCloudActive(config)) {
    throw new Error('Enable and save Supabase Cloud Sync first.');
  }

  const localUsers = readJson<User[]>(KEYS.USERS, []);
  const localSpots = loadLocalSpots();
  const localCalls = readJson<CallRecord[]>(KEYS.CALLS, []);

  let usersSynced = 0;
  let spotsSynced = 0;
  let callsSynced = 0;

  for (const u of localUsers) {
    if (await upsertCloudUser(config, { ...u, role: u.role ?? 'user' })) {
      usersSynced++;
    }
  }
  for (const s of localSpots) {
    if (await upsertCloudSpot(config, s)) {
      spotsSynced++;
    }
  }
  for (const c of localCalls) {
    await insertCloudCall(config, c);
    callsSynced++;
  }

  return { usersSynced, spotsSynced, callsSynced };
}

// ---------------------------------------------------------------------------
// Authentication & User Accounts (Local + Supabase PostgreSQL)
// ---------------------------------------------------------------------------

function normalizeLocalUsers(): User[] {
  const users = readJson<User[]>(KEYS.USERS, []);
  return users.map((u, idx) => ({
    ...u,
    role: u.role ?? (idx === 0 ? 'admin' : 'user'),
  }));
}

export function getCurrentUser(): PublicUser | null {
  const sessionId = localStorage.getItem(KEYS.SESSION);
  if (!sessionId) return null;
  const users = normalizeLocalUsers();
  const found = users.find((u) => u.id === sessionId);
  return found ? toPublicUser(found) : null;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  role?: UserRole;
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

  const config = getCloudConfig();
  const cloudUsers = await fetchCloudUsers(config);
  const localUsers = normalizeLocalUsers();
  const existingUsers = cloudUsers ?? localUsers;
  const normalizedDigits = phone.replace(/\D/g, '');

  if (existingUsers.some((u) => u.email.toLowerCase() === email)) {
    throw new Error('An account with this email already exists. Please sign in.');
  }
  if (
    existingUsers.some((u) => u.phone.replace(/\D/g, '') === normalizedDigits)
  ) {
    throw new Error(
      'An account with this phone number already exists. Please sign in.'
    );
  }

  const configuredAdmin = getConfiguredAdminEmail();
  const isFirstAccount = existingUsers.length === 0;
  const assignedRole: UserRole =
    input.role ??
    (isFirstAccount || (configuredAdmin && email === configuredAdmin)
      ? 'admin'
      : 'user');

  const id = generateId('usr');
  const passwordHash = await hashPassword(password, email);
  const newUser: User = {
    id,
    name,
    email,
    phone,
    passwordHash,
    role: assignedRole,
    createdAt: new Date().toISOString(),
  };

  await upsertCloudUser(config, newUser);
  const nextLocal = [
    ...localUsers.filter((u) => u.id !== newUser.id),
    newUser,
  ];
  writeJson(KEYS.USERS, nextLocal);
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

  const config = getCloudConfig();
  const cloudUsers = await fetchCloudUsers(config);
  const localUsers = normalizeLocalUsers();

  // Merge cloud & local users (preferring cloud when available)
  const mergedMap = new Map<string, User>();
  localUsers.forEach((u) => mergedMap.set(u.id, u));
  (cloudUsers ?? []).forEach((u) => mergedMap.set(u.id, u));
  const pool = Array.from(mergedMap.values());

  const user = pool.find(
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

  writeJson(KEYS.USERS, pool);
  localStorage.setItem(KEYS.SESSION, user.id);
  return toPublicUser(user);
}

export async function loginDemoUser(): Promise<PublicUser> {
  const demoEmail = 'demo@parknear.app';
  const users = normalizeLocalUsers();
  const existing = users.find((u) => u.email === demoEmail);
  if (existing) {
    const promoted: User = { ...existing, role: 'admin' };
    writeJson(
      KEYS.USERS,
      users.map((u) => (u.id === existing.id ? promoted : u))
    );
    localStorage.setItem(KEYS.SESSION, promoted.id);
    return toPublicUser(promoted);
  }
  return registerUser({
    name: 'Aarav Demo (Admin)',
    email: demoEmail,
    phone: '+91 98765 00001',
    password: 'demo-user-123',
    role: 'admin',
  });
}

export function logoutUser(): void {
  localStorage.removeItem(KEYS.SESSION);
}

/**
 * Allows a signed-in user to unlock Admin Dashboard access using the admin passcode.
 */
export async function unlockAdminWithPasscode(
  userId: string,
  passcode: string
): Promise<PublicUser> {
  if (passcode.trim() !== getAdminPasscode()) {
    throw new Error('Invalid admin passcode.');
  }
  return updateUserRole(userId, 'admin');
}

export async function loadAllUsers(): Promise<{
  users: PublicUser[];
  source: 'cloud' | 'local';
}> {
  const config = getCloudConfig();
  const cloudUsers = await fetchCloudUsers(config);
  if (cloudUsers) {
    writeJson(KEYS.USERS, cloudUsers);
    return {
      users: cloudUsers.map(toPublicUser),
      source: 'cloud',
    };
  }
  const localUsers = normalizeLocalUsers().sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  return {
    users: localUsers.map(toPublicUser),
    source: 'local',
  };
}

export async function updateUserRole(
  userId: string,
  role: UserRole
): Promise<PublicUser> {
  const config = getCloudConfig();
  const localUsers = normalizeLocalUsers();
  const idx = localUsers.findIndex((u) => u.id === userId);
  if (idx === -1) {
    throw new Error('User not found.');
  }

  const updated: User = { ...localUsers[idx], role };
  const next = [...localUsers];
  next[idx] = updated;
  writeJson(KEYS.USERS, next);
  await upsertCloudUser(config, updated);
  return toPublicUser(updated);
}

// ---------------------------------------------------------------------------
// Parking Spots CRUD (Local + Supabase PostgreSQL)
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
  if (isCloudActive(config)) {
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

export async function appendMultipleSpots(
  newSpots: ParkingSpot[]
): Promise<ParkingSpot[]> {
  const current = loadLocalSpots();
  const merged = [...newSpots, ...current];
  writeJson(KEYS.SPOTS, merged);
  const config = getCloudConfig();
  if (isCloudActive(config)) {
    for (const s of newSpots) {
      await upsertCloudSpot(config, s);
    }
  }
  return merged;
}

export async function updateParkingSpot(
  spotId: string,
  actorId: string,
  patch: Partial<Omit<ParkingSpot, 'id' | 'ownerId' | 'createdAt'>>,
  options?: { isAdmin?: boolean }
): Promise<ParkingSpot> {
  const current = loadLocalSpots();
  const index = current.findIndex((s) => s.id === spotId);
  if (index === -1) throw new Error('Parking spot not found.');
  if (!options?.isAdmin && current[index].ownerId !== actorId) {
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
  actorId: string,
  options?: { isAdmin?: boolean }
): Promise<void> {
  const current = loadLocalSpots();
  const target = current.find((s) => s.id === spotId);
  if (!target) return;
  if (!options?.isAdmin && target.ownerId !== actorId) {
    throw new Error('You can only delete your own parking listings.');
  }
  writeJson(
    KEYS.SPOTS,
    current.filter((s) => s.id !== spotId)
  );
  await deleteCloudSpot(getCloudConfig(), spotId);
}

// ---------------------------------------------------------------------------
// Call History & Saved Spots (Local + Supabase PostgreSQL)
// ---------------------------------------------------------------------------

export function getUserCallHistory(userId: string): CallRecord[] {
  const all = readJson<CallRecord[]>(KEYS.CALLS, []);
  return all
    .filter((c) => c.userId === userId)
    .sort((a, b) => b.calledAt.localeCompare(a.calledAt));
}

export async function loadAllCallLogs(): Promise<{
  calls: CallRecord[];
  source: 'cloud' | 'local';
}> {
  const config = getCloudConfig();
  const cloudCalls = await fetchCloudCalls(config);
  if (cloudCalls) {
    writeJson(KEYS.CALLS, cloudCalls);
    return { calls: cloudCalls, source: 'cloud' };
  }
  const localCalls = readJson<CallRecord[]>(KEYS.CALLS, []).sort((a, b) =>
    b.calledAt.localeCompare(a.calledAt)
  );
  return { calls: localCalls, source: 'local' };
}

export function logPortalCall(
  caller: Pick<PublicUser, 'id' | 'name' | 'phone'>,
  spot: ParkingSpot,
  priceLabel: string
): CallRecord {
  const all = readJson<CallRecord[]>(KEYS.CALLS, []);
  const record: CallRecord = {
    id: generateId('call'),
    userId: caller.id,
    callerName: caller.name,
    callerPhone: caller.phone,
    spotId: spot.id,
    spotTitle: spot.title,
    spotArea: `${spot.area}${spot.city ? `, ${spot.city}` : ''}`,
    ownerName: spot.ownerName,
    contactPhone: spot.contactPhone,
    priceLabel,
    calledAt: new Date().toISOString(),
  };
  writeJson(KEYS.CALLS, [record, ...all].slice(0, 200));
  void insertCloudCall(getCloudConfig(), record);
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

// ---------------------------------------------------------------------------
// CSV Export Helper for Admin Dashboard
// ---------------------------------------------------------------------------

export function buildCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const escapeCell = (value: string | number) => {
    const str = String(value ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  return [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
}
