export type VehicleType = 'car' | 'bike' | 'suv' | 'ev';

export type PricingUnit = 'hour' | 'day' | 'month';

export type CurrencySymbol = '₹' | '$' | '€' | '£';

export type UserRole = 'user' | 'admin';

export type Amenity =
  | 'covered'
  | 'cctv'
  | 'guard'
  | 'ev_charging'
  | 'lit'
  | 'gated';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  createdAt: string;
}

export interface ParkingSpot {
  id: string;
  ownerId: string;
  ownerName: string;
  contactPhone: string;
  title: string;
  area: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  price: number;
  currency: CurrencySymbol;
  pricingUnit: PricingUnit;
  vehicleTypes: VehicleType[];
  totalSlots: number;
  availableSlots: number;
  isAvailable: boolean;
  openHours: string;
  amenities: Amenity[];
  notes?: string;
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CallRecord {
  id: string;
  userId: string;
  callerName: string;
  callerPhone: string;
  spotId: string;
  spotTitle: string;
  spotArea: string;
  ownerName: string;
  contactPhone: string;
  priceLabel: string;
  calledAt: string;
}

export type SortOption = 'nearest' | 'price_low' | 'price_high' | 'newest';

export interface SearchFilters {
  query: string;
  vehicleType: VehicleType | 'all';
  onlyAvailable: boolean;
  amenities: Amenity[];
  sortBy: SortOption;
  maxPrice: number | null;
}

export interface CloudConfig {
  enabled: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface CloudHealthReport {
  connected: boolean;
  tables: {
    app_users: boolean;
    parking_spots: boolean;
    call_logs: boolean;
  };
  message: string;
}
