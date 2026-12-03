import type { Amenity, PricingUnit, VehicleType } from '../types';

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  car: 'Car',
  bike: 'Bike / 2W',
  suv: 'SUV',
  ev: 'EV',
};

export const AMENITY_LABELS: Record<Amenity, string> = {
  covered: 'Covered',
  cctv: 'CCTV',
  guard: 'Security Guard',
  ev_charging: 'EV Charging',
  lit: 'Well Lit',
  gated: 'Gated',
};

export const PRICING_UNIT_LABELS: Record<PricingUnit, string> = {
  hour: 'Per Hour',
  day: 'Per Day',
  month: 'Per Month',
};

export const ALL_VEHICLE_TYPES: VehicleType[] = ['car', 'bike', 'suv', 'ev'];
export const ALL_AMENITIES: Amenity[] = [
  'covered',
  'cctv',
  'guard',
  'ev_charging',
  'lit',
  'gated',
];
