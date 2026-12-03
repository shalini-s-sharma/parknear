import L from 'leaflet';
import {
  AlertCircle,
  Camera,
  Crosshair,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  Amenity,
  CurrencySymbol,
  GeoPoint,
  ParkingSpot,
  PricingUnit,
  PublicUser,
  VehicleType,
} from '../types';
import { geocodeLocation, reverseGeocode } from '../utils/geo';
import {
  ALL_AMENITIES,
  ALL_VEHICLE_TYPES,
  AMENITY_LABELS,
  PRICING_UNIT_LABELS,
  VEHICLE_LABELS,
} from '../utils/labels';

export interface SpotFormValues {
  title: string;
  area: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  price: number;
  currency: CurrencySymbol;
  pricingUnit: PricingUnit;
  ownerName: string;
  contactPhone: string;
  vehicleTypes: VehicleType[];
  totalSlots: number;
  availableSlots: number;
  isAvailable: boolean;
  openHours: string;
  amenities: Amenity[];
  notes: string;
  imageUrl?: string;
}

interface AddParkingModalProps {
  user: PublicUser;
  initialCenter: GeoPoint;
  editingSpot?: ParkingSpot | null;
  onClose: () => void;
  onSubmit: (values: SpotFormValues) => Promise<void>;
}

export function AddParkingModal({
  user,
  initialCenter,
  editingSpot,
  onClose,
  onSubmit,
}: AddParkingModalProps) {
  const [title, setTitle] = useState(editingSpot?.title ?? '');
  const [area, setArea] = useState(editingSpot?.area ?? '');
  const [city, setCity] = useState(editingSpot?.city ?? '');
  const [address, setAddress] = useState(editingSpot?.address ?? '');
  const [lat, setLat] = useState(editingSpot?.lat ?? initialCenter.lat);
  const [lng, setLng] = useState(editingSpot?.lng ?? initialCenter.lng);
  const [price, setPrice] = useState(editingSpot ? String(editingSpot.price) : '40');
  const [currency, setCurrency] = useState<CurrencySymbol>(
    editingSpot?.currency ?? '₹'
  );
  const [pricingUnit, setPricingUnit] = useState<PricingUnit>(
    editingSpot?.pricingUnit ?? 'hour'
  );
  const [ownerName, setOwnerName] = useState(editingSpot?.ownerName ?? user.name);
  const [contactPhone, setContactPhone] = useState(
    editingSpot?.contactPhone ?? user.phone
  );
  const [vehicleTypes, setVehicleTypes] = useState<VehicleType[]>(
    editingSpot?.vehicleTypes ?? ['car', 'bike']
  );
  const [totalSlots, setTotalSlots] = useState(
    editingSpot ? String(editingSpot.totalSlots) : '2'
  );
  const [openHours, setOpenHours] = useState(
    editingSpot?.openHours ?? '24/7 Access'
  );
  const [amenities, setAmenities] = useState<Amenity[]>(
    editingSpot?.amenities ?? ['covered', 'cctv']
  );
  const [notes, setNotes] = useState(editingSpot?.notes ?? '');
  const [imageUrl, setImageUrl] = useState<string | undefined>(
    editingSpot?.imageUrl
  );

  const [locating, setLocating] = useState(false);
  const [searchingPin, setSearchingPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pinRef = useRef<L.Marker | null>(null);

  // Initialize interactive click-to-pin mini map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [lat, lng],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: 'parknear-marker-wrapper',
      html: '<div class="parknear-price-pill is-selected">📍 Pin</div>',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    const marker = L.marker([lat, lng], { icon: pinIcon, draggable: true }).addTo(
      map
    );

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setLat(Number(pos.lat.toFixed(6)));
      setLng(Number(pos.lng.toFixed(6)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const nextLat = Number(e.latlng.lat.toFixed(6));
      const nextLng = Number(e.latlng.lng.toFixed(6));
      setLat(nextLat);
      setLng(nextLng);
      marker.setLatLng([nextLat, nextLng]);
    });

    mapRef.current = map;
    pinRef.current = marker;

    // Ensure tiles render properly after modal animation
    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapRef.current = null;
      pinRef.current = null;
    };
  }, []);

  // Keep pin synchronized when coordinates change via geocoding or GPS
  useEffect(() => {
    if (mapRef.current && pinRef.current) {
      pinRef.current.setLatLng([lat, lng]);
      mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 14));
    }
  }, [lat, lng]);

  const handleLocateAddress = async () => {
    const q = [area, address, city].filter(Boolean).join(', ');
    if (!q.trim()) {
      setError('Enter an area or address first to pin it on the map.');
      return;
    }
    setError(null);
    setSearchingPin(true);
    const res = await geocodeLocation(q);
    setSearchingPin(false);
    if (!res) {
      setError('Could not locate that address. Click directly on the map to set the exact pin.');
      return;
    }
    setLat(Number(res.lat.toFixed(6)));
    setLng(Number(res.lng.toFixed(6)));
    if (!area.trim()) setArea(res.area);
    if (!city.trim() && res.city) setCity(res.city);
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        const rev = await reverseGeocode(nextLat, nextLng);
        if (rev) {
          if (!area.trim()) setArea(rev.area);
          if (!city.trim() && rev.city) setCity(rev.city);
          if (!address.trim()) setAddress(rev.address);
        }
        setLocating(false);
      },
      () => {
        setError('Unable to fetch GPS location. Please click directly on the map.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 720;
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setImageUrl(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const toggleVehicle = (v: VehicleType) => {
    setVehicleTypes((prev) =>
      prev.includes(v)
        ? prev.length > 1
          ? prev.filter((item) => item !== v)
          : prev
        : [...prev, v]
    );
  };

  const toggleAmenity = (a: Amenity) => {
    setAmenities((prev) =>
      prev.includes(a) ? prev.filter((item) => item !== a) : [...prev, a]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(price);
    const parsedSlots = Math.max(1, Math.round(Number(totalSlots) || 1));

    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Please enter a valid parking amount greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title,
        area,
        city,
        address,
        lat,
        lng,
        price: parsedPrice,
        currency,
        pricingUnit,
        ownerName,
        contactPhone,
        vehicleTypes,
        totalSlots: parsedSlots,
        availableSlots: editingSpot
          ? Math.min(editingSpot.availableSlots, parsedSlots)
          : parsedSlots,
        isAvailable: editingSpot ? editingSpot.isAvailable : true,
        openHours: openHours.trim() || '24/7 Access',
        amenities,
        notes: notes.trim(),
        imageUrl,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save parking spot.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-spot-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div>
            <h2
              id="add-spot-title"
              className="text-lg font-extrabold text-slate-900"
            >
              {editingSpot ? 'Edit Your Parking Listing' : 'List Your Parking Space'}
            </h2>
            <p className="text-xs text-slate-500">
              Earn daily by sharing unused parking. Your contact is only shown to
              registered members.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Title & Pricing */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Parking Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Covered Basement Parking near Metro Gate 2"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Parking Amount &amp; Billing *
              </label>
              <div className="flex gap-1.5">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencySymbol)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  <option value="₹">₹</option>
                  <option value="$">$</option>
                  <option value="€">€</option>
                  <option value="£">£</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="40"
                  className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <select
                  value={pricingUnit}
                  onChange={(e) => setPricingUnit(e.target.value as PricingUnit)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  {(['hour', 'day', 'month'] as PricingUnit[]).map((u) => (
                    <option key={u} value={u}>
                      {PRICING_UNIT_LABELS[u]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contact Number (For Direct Calls) *
              </label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Owner / Contact Name *
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Your Name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Total Slots
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={totalSlots}
                  onChange={(e) => setTotalSlots(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Open Hours
                </label>
                <input
                  type="text"
                  value={openHours}
                  onChange={(e) => setOpenHours(e.target.value)}
                  placeholder="24/7 Access"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Location + Interactive Pin Map */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <MapPin className="h-4 w-4 text-blue-600" />
                Location &amp; Exact Map Pin
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLocateAddress}
                  disabled={searchingPin}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {searchingPin ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  Pin Address
                </button>
                <button
                  type="button"
                  onClick={handleUseCurrentGps}
                  disabled={locating}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="h-3.5 w-3.5" />
                  )}
                  Use My GPS
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Area / Locality * (e.g. Koramangala)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City (e.g. Bengaluru)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Full street address & landmark *"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none sm:col-span-2"
              />
            </div>

            <div className="h-44 w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-100">
              <div ref={mapContainerRef} className="h-full w-full" />
            </div>
            <p className="text-[11px] text-slate-500">
              Click or drag the pin on the map to mark the exact entrance ({lat},{' '}
              {lng}).
            </p>
          </div>

          {/* Vehicle Types & Amenities */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Supported Vehicles
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_VEHICLE_TYPES.map((v) => {
                  const active = vehicleTypes.includes(v);
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => toggleVehicle(v)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {VEHICLE_LABELS[v]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Amenities
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_AMENITIES.map((a) => {
                  const active = amenities.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleAmenity(a)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {AMENITY_LABELS[a]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Notes & Optional Photo */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Parking Instructions (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Call 5 mins before arriving so I can open the main gate."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Spot Photo (Optional)
              </label>
              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700">
                  <Camera className="h-4 w-4" />
                  {imageUrl ? 'Change Photo' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
                {imageUrl && (
                  <div className="relative h-12 w-16 overflow-hidden rounded-lg border border-slate-200">
                    <img
                      src={imageUrl}
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl(undefined)}
                      className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/75 p-0.5 text-white cursor-pointer"
                      aria-label="Remove photo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Saving...'
                : editingSpot
                  ? 'Save Changes'
                  : 'Publish Parking Spot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
