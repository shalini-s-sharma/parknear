import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { GeoPoint } from '../types';
import { formatPriceLabel } from '../utils/geo';
import type { ParkingSpotWithDistance } from '../utils/search';

interface ParkingMapProps {
  spots: ParkingSpotWithDistance[];
  selectedSpotId: string | null;
  userLocation: GeoPoint | null;
  mapFocus: { lat: number; lng: number; zoom?: number } | null;
  onSelectSpot: (spotId: string) => void;
}

const DEFAULT_CENTER: [number, number] = [28.6139, 77.209]; // New Delhi default

export function ParkingMap({
  spots,
  selectedSpotId,
  userLocation,
  mapFocus,
  onSelectSpot,
}: ParkingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const onSelectRef = useRef(onSelectSpot);

  onSelectRef.current = onSelectSpot;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  // Sync parking spot price-pill markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    spots.forEach((spot) => {
      const isSelected = spot.id === selectedSpotId;
      const isFull = !spot.isAvailable || spot.availableSlots <= 0;
      const label = formatPriceLabel(spot.price, spot.currency, spot.pricingUnit);

      const icon = L.divIcon({
        className: 'parknear-marker-wrapper',
        html: `<div class="parknear-price-pill ${isFull ? 'is-full' : ''} ${
          isSelected ? 'is-selected' : ''
        }">${label}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([spot.lat, spot.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : isFull ? 0 : 100,
      });

      marker.on('click', () => {
        onSelectRef.current(spot.id);
      });

      marker.bindTooltip(
        `<div style="font-weight:700;font-size:12px;">${escapeHtml(
          spot.title
        )}</div><div style="font-size:11px;color:#475569;">${escapeHtml(
          spot.area
        )} • ${isFull ? 'Full' : `${spot.availableSlots} slots`}</div>`,
        {
          direction: 'top',
          offset: [0, -14],
        }
      );

      marker.addTo(layer);
    });
  }, [spots, selectedSpotId]);

  // Sync user GPS marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (userLocation) {
      const userIcon = L.divIcon({
        className: 'parknear-marker-wrapper',
        html: '<div class="parknear-user-dot" title="Your location"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      userMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], {
        icon: userIcon,
        zIndexOffset: 1200,
      })
        .bindTooltip('Your location', { direction: 'top', offset: [0, -10] })
        .addTo(map);
    }
  }, [userLocation]);

  // Fly map when focus target changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapFocus) return;
    map.flyTo([mapFocus.lat, mapFocus.lng], mapFocus.zoom ?? 14, {
      duration: 0.75,
    });
  }, [mapFocus]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-inner">
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex items-center gap-2 rounded-xl bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-600 shadow-md ring-1 ring-slate-200/80 backdrop-blur">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Available
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Selected
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Full
        </span>
      </div>
    </div>
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
