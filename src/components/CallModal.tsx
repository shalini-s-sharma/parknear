import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  PhoneCall,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { ParkingSpot } from '../types';
import {
  formatPriceLabel,
  toTelHref,
  toWhatsAppHref,
} from '../utils/geo';

interface CallModalProps {
  spot: ParkingSpot;
  callerName: string;
  onClose: () => void;
  onDialInitiated: (spot: ParkingSpot) => void;
}

export function CallModal({
  spot,
  callerName,
  onClose,
  onDialInitiated,
}: CallModalProps) {
  const [copied, setCopied] = useState(false);
  const [callTriggered, setCallTriggered] = useState(false);

  const priceLabel = formatPriceLabel(spot.price, spot.currency, spot.pricingUnit);
  const telHref = toTelHref(spot.contactPhone);
  const whatsappHref = toWhatsAppHref(
    spot.contactPhone,
    `Hi ${spot.ownerName}, I'm ${callerName} from ParkNear. Is your parking at "${spot.title}" (${priceLabel}) available right now?`
  );
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(spot.contactPhone);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDialClick = () => {
    setCallTriggered(true);
    onDialInitiated(spot);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="call-modal-title"
        className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between bg-emerald-600 px-5 py-4 text-white">
          <div>
            <div className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified Member Direct Call
            </div>
            <h2 id="call-modal-title" className="mt-1.5 text-lg font-extrabold">
              Call {spot.ownerName}
            </h2>
            <p className="text-xs text-emerald-50">
              {spot.title} • {priceLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-emerald-100 hover:bg-white/15 hover:text-white cursor-pointer"
            aria-label="Close call dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Phone Box */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Owner Contact Number
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold tracking-wide text-slate-900">
              {spot.contactPhone}
            </p>
            <p className="mt-1 flex items-center justify-center gap-1 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              {spot.area}
              {spot.city ? `, ${spot.city}` : ''}
            </p>
          </div>

          {callTriggered && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-blue-800">
              Opening your phone dialer for <strong>{spot.contactPhone}</strong>{' '}
              and saved to your Call History. On desktop without a dialer app,
              you can copy the number or message via WhatsApp below.
            </div>
          )}

          {/* Primary Call Action */}
          <a
            href={telHref}
            onClick={handleDialClick}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-base font-extrabold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.99]"
          >
            <PhoneCall className="h-5 w-5" />
            Call Now from Portal
          </a>

          {/* Secondary Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Number Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Number
                </>
              )}
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onDialInitiated(spot)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp Owner
            </a>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Timing: {spot.openHours}</span>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
            >
              Open Directions <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
