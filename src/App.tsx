import {
  CheckCircle2,
  List,
  Lock,
  Map as MapIcon,
  MapPin,
  PlusCircle,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import {
  AddParkingModal,
  type SpotFormValues,
} from './components/AddParkingModal';
import { AdminModal } from './components/AdminModal';
import { AuthModal } from './components/AuthModal';
import { CallModal } from './components/CallModal';
import { Navbar } from './components/Navbar';
import { ParkingCard } from './components/ParkingCard';
import { ParkingMap } from './components/ParkingMap';
import { SearchBar } from './components/SearchBar';
import { createNearbySampleSpots } from './data/seedSpots';
import {
  addParkingSpot,
  appendMultipleSpots,
  deleteParkingSpot,
  getCurrentUser,
  getSavedSpotIds,
  getUserCallHistory,
  loadSpots,
  logPortalCall,
  logoutUser,
  toggleSavedSpot,
  updateParkingSpot,
} from './services/storage';
import type {
  CallRecord,
  GeoPoint,
  ParkingSpot,
  PublicUser,
  SearchFilters,
} from './types';
import {
  formatPriceLabel,
  geocodeLocation,
  reverseGeocode,
} from './utils/geo';
import {
  filterAndSortSpots,
  type ParkingSpotWithDistance,
} from './utils/search';

type PendingAuthAction =
  | { type: 'call'; spot: ParkingSpot }
  | { type: 'add_spot' }
  | { type: 'save_spot'; spotId: string }
  | null;

const INITIAL_FILTERS: SearchFilters = {
  query: '',
  vehicleType: 'all',
  onlyAvailable: false,
  amenities: [],
  sortBy: 'nearest',
  maxPrice: null,
};

export function App() {
  const [user, setUser] = useState<PublicUser | null>(() => getCurrentUser());
  const [spots, setSpots] = useState<ParkingSpot[]>([]);
  const [cloudConnected, setCloudConnected] = useState(false);

  const [filters, setFilters] = useState<SearchFilters>(INITIAL_FILTERS);
  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null);
  const [searchAnchor, setSearchAnchor] = useState<GeoPoint | null>(null);
  const [activeAreaBadge, setActiveAreaBadge] = useState<string | null>(null);
  const [mapFocus, setMapFocus] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
  } | null>({ lat: 28.6139, lng: 77.209, zoom: 11 });

  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');

  const [isLocating, setIsLocating] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);

  // Modals & Pending Auth Resume
  const [authModal, setAuthModal] = useState<{
    open: boolean;
    mode: 'login' | 'register';
    contextMessage?: string;
  }>({ open: false, mode: 'register' });
  const [pendingAction, setPendingAction] = useState<PendingAuthAction>(null);

  const [addSpotModal, setAddSpotModal] = useState<{
    open: boolean;
    editingSpot: ParkingSpot | null;
  }>({ open: false, editingSpot: null });

  const [callingSpot, setCallingSpot] = useState<ParkingSpot | null>(null);

  const [accountModal, setAccountModal] = useState<{
    open: boolean;
    tab: 'listings' | 'calls' | 'saved' | 'cloud';
  }>({ open: false, tab: 'listings' });
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const [savedSpotIds, setSavedSpotIds] = useState<string[]>([]);
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const refreshSpots = async () => {
    const result = await loadSpots();
    setSpots(result.spots);
    setCloudConnected(result.source === 'cloud');
  };

  useEffect(() => {
    void refreshSpots();
  }, []);

  useEffect(() => {
    if (user) {
      setSavedSpotIds(getSavedSpotIds(user.id));
      setCallHistory(getUserCallHistory(user.id));
    } else {
      setSavedSpotIds([]);
      setCallHistory([]);
    }
  }, [user]);

  const activeAnchor = searchAnchor ?? userLocation;

  const filteredSpots = useMemo(
    () => filterAndSortSpots(spots, filters, activeAnchor),
    [spots, filters, activeAnchor]
  );

  const quickAreas = useMemo(() => {
    const unique = new Set<string>();
    spots.forEach((s) => {
      if (s.area) unique.add(s.area);
    });
    return Array.from(unique).slice(0, 6);
  }, [spots]);

  // Handlers
  const handleSelectSpot = (spotId: string) => {
    setSelectedSpotId(spotId);
    const spot = spots.find((s) => s.id === spotId);
    if (spot) {
      setMapFocus({ lat: spot.lat, lng: spot.lng, zoom: 15 });
      const cardEl = document.getElementById(`spot-card-${spotId}`);
      if (cardEl && mobileView === 'list') {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  };

  const handleGeocodeSearch = async (query: string) => {
    // First check if local spots directly match text
    const lower = query.toLowerCase();
    const localMatch = spots.find(
      (s) =>
        s.area.toLowerCase().includes(lower) ||
        s.city.toLowerCase().includes(lower) ||
        s.address.toLowerCase().includes(lower) ||
        s.title.toLowerCase().includes(lower)
    );

    setIsGeocoding(true);
    const geo = await geocodeLocation(query);
    setIsGeocoding(false);

    if (geo) {
      setSearchAnchor({ lat: geo.lat, lng: geo.lng });
      setActiveAreaBadge(geo.area || query);
      setMapFocus({ lat: geo.lat, lng: geo.lng, zoom: 13 });
    } else if (localMatch) {
      setSearchAnchor({ lat: localMatch.lat, lng: localMatch.lng });
      setActiveAreaBadge(localMatch.area);
      setMapFocus({ lat: localMatch.lat, lng: localMatch.lng, zoom: 14 });
    } else {
      showToast(`Showing text matches for "${query}"`);
    }
  };

  const handleUseNearMe = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setUserLocation(coords);
        setSearchAnchor(coords);
        setFilters((prev) => ({ ...prev, query: '', sortBy: 'nearest' }));
        setMapFocus({ lat: coords.lat, lng: coords.lng, zoom: 14 });

        const rev = await reverseGeocode(coords.lat, coords.lng);
        setActiveAreaBadge(rev ? `${rev.area}${rev.city ? `, ${rev.city}` : ''}` : 'Your GPS Location');
        setIsLocating(false);
        showToast('Sorted parking spots by distance from your location');
      },
      () => {
        setIsLocating(false);
        showToast('Location permission denied. Search any area manually above.');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handleGenerateNearbyDemoSpots = async () => {
    const center = activeAnchor ?? { lat: 28.6139, lng: 77.209 };
    const parts = (activeAreaBadge ?? 'Local Area').split(',');
    const generated = createNearbySampleSpots(
      center.lat,
      center.lng,
      parts[0]?.trim() || 'Your Area',
      parts[1]?.trim() || ''
    );
    const updated = await appendMultipleSpots(generated);
    setSpots(updated);
    setMapFocus({ lat: center.lat, lng: center.lng, zoom: 15 });
    showToast('Added 3 sample parking spots right around this area!');
  };

  const handleOpenAddSpot = () => {
    if (!user) {
      setPendingAction({ type: 'add_spot' });
      setAuthModal({
        open: true,
        mode: 'register',
        contextMessage:
          'Register or sign in to publish your parking spot and manage availability.',
      });
      return;
    }
    setAddSpotModal({ open: true, editingSpot: null });
  };

  const handleRequireAuthToCall = (spot: ParkingSpotWithDistance) => {
    setPendingAction({ type: 'call', spot });
    setAuthModal({
      open: true,
      mode: 'register',
      contextMessage: `Register free in seconds to reveal ${spot.ownerName}'s contact number and call directly for "${spot.title}".`,
    });
  };

  const handleCallSpot = (spot: ParkingSpot) => {
    if (!user) {
      setPendingAction({ type: 'call', spot });
      setAuthModal({
        open: true,
        mode: 'register',
        contextMessage: `Register free to view ${spot.ownerName}'s phone number and call directly.`,
      });
      return;
    }
    setCallingSpot(spot);
  };

  const handleDialInitiated = (spot: ParkingSpot) => {
    if (!user) return;
    const priceLabel = formatPriceLabel(
      spot.price,
      spot.currency,
      spot.pricingUnit
    );
    logPortalCall(user, spot, priceLabel);
    setCallHistory(getUserCallHistory(user.id));
  };

  const handleToggleSave = (spotId: string) => {
    if (!user) {
      setPendingAction({ type: 'save_spot', spotId });
      setAuthModal({
        open: true,
        mode: 'register',
        contextMessage: 'Register or sign in to bookmark parking spots for daily access.',
      });
      return;
    }
    const next = toggleSavedSpot(user.id, spotId);
    setSavedSpotIds(next);
  };

  const handleAuthSuccess = (loggedInUser: PublicUser) => {
    setUser(loggedInUser);
    setAuthModal({ open: false, mode: 'login' });
    showToast(`Welcome, ${loggedInUser.name}! All owner phone numbers are now unlocked.`);

    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;

    if (action.type === 'call') {
      setCallingSpot(action.spot);
    } else if (action.type === 'add_spot') {
      setAddSpotModal({ open: true, editingSpot: null });
    } else if (action.type === 'save_spot') {
      setSavedSpotIds(toggleSavedSpot(loggedInUser.id, action.spotId));
    }
  };

  const handleLogout = () => {
    logoutUser();
    setUser(null);
    setCallingSpot(null);
    setAdminModalOpen(false);
    setAccountModal((prev) => ({ ...prev, open: false }));
    showToast('Signed out. Owner contact numbers are now hidden.');
  };

  const handleSaveSpotForm = async (values: SpotFormValues) => {
    if (!user) return;

    if (addSpotModal.editingSpot) {
      const updated = await updateParkingSpot(
        addSpotModal.editingSpot.id,
        user.id,
        values
      );
      setSpots((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
      setSelectedSpotId(updated.id);
      setMapFocus({ lat: updated.lat, lng: updated.lng, zoom: 15 });
      showToast('Parking listing updated!');
    } else {
      const created = await addParkingSpot({
        ...values,
        ownerId: user.id,
      });
      setSpots((prev) => [created, ...prev]);
      setSelectedSpotId(created.id);
      setFilters((prev) => ({ ...prev, query: '' }));
      setMapFocus({ lat: created.lat, lng: created.lng, zoom: 15 });
      showToast('Your parking spot is now live on the map!');
    }
  };

  const handleToggleAvailability = async (spot: ParkingSpot) => {
    if (!user) return;
    const nextAvailable = !spot.isAvailable;
    const updated = await updateParkingSpot(spot.id, user.id, {
      isAvailable: nextAvailable,
      availableSlots: nextAvailable ? Math.max(1, spot.availableSlots || spot.totalSlots) : 0,
    });
    setSpots((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    showToast(
      nextAvailable ? 'Marked parking as Available' : 'Marked parking as Full'
    );
  };

  const handleDeleteSpot = async (spotId: string) => {
    if (!user) return;
    await deleteParkingSpot(spotId, user.id);
    setSpots((prev) => prev.filter((s) => s.id !== spotId));
    if (selectedSpotId === spotId) setSelectedSpotId(null);
    showToast('Parking listing deleted.');
  };

  const handleAdminToggleSpot = async (spot: ParkingSpot) => {
    if (!user || user.role !== 'admin') return;
    const nextAvailable = !spot.isAvailable;
    const updated = await updateParkingSpot(
      spot.id,
      user.id,
      {
        isAvailable: nextAvailable,
        availableSlots: nextAvailable
          ? Math.max(1, spot.availableSlots || spot.totalSlots)
          : 0,
      },
      { isAdmin: true }
    );
    setSpots((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    showToast(
      nextAvailable
        ? 'Admin: Marked spot Available'
        : 'Admin: Marked spot Full'
    );
  };

  const handleAdminDeleteSpot = async (spotId: string) => {
    if (!user || user.role !== 'admin') return;
    await deleteParkingSpot(spotId, user.id, { isAdmin: true });
    setSpots((prev) => prev.filter((s) => s.id !== spotId));
    if (selectedSpotId === spotId) setSelectedSpotId(null);
    showToast('Admin: Deleted parking listing.');
  };

  const nearestDistanceKm =
    filteredSpots.length > 0 && filteredSpots[0].distanceKm !== null
      ? filteredSpots[0].distanceKm
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar
        user={user}
        totalSpots={spots.length}
        cloudConnected={cloudConnected}
        onOpenAddSpot={handleOpenAddSpot}
        onOpenAuth={(mode) => {
          setPendingAction(null);
          setAuthModal({ open: true, mode });
        }}
        onOpenAccount={(tab = 'listings') =>
          setAccountModal({ open: true, tab })
        }
        onOpenAdmin={() => setAdminModalOpen(true)}
        onLogout={handleLogout}
      />

      {/* Guest Privacy Banner */}
      {!user && (
        <div className="border-b border-amber-200/80 bg-gradient-to-r from-amber-50 via-white to-blue-50">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
            <div className="flex items-center gap-2 text-slate-700">
              <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                <strong>Privacy First:</strong> Search nearby parking freely.{' '}
                <strong className="text-slate-900">
                  Register free to unlock owner phone numbers and call directly from
                  ParkNear.
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingAction(null);
                setAuthModal({ open: true, mode: 'register' });
              }}
              className="font-bold text-blue-600 hover:underline cursor-pointer"
            >
              Register in 15 sec →
            </button>
          </div>
        </div>
      )}

      <SearchBar
        filters={filters}
        onChangeFilters={setFilters}
        onGeocodeSearch={handleGeocodeSearch}
        onUseNearMe={handleUseNearMe}
        isLocating={isLocating}
        isGeocoding={isGeocoding}
        activeAreaBadge={activeAreaBadge}
        onClearAreaAnchor={() => {
          setSearchAnchor(null);
          setActiveAreaBadge(null);
        }}
        quickAreas={quickAreas}
      />

      {/* Mobile View Switcher */}
      <div className="sticky top-[65px] z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
        <span className="text-xs font-bold text-slate-600">
          {filteredSpots.length}{' '}
          {filteredSpots.length === 1 ? 'parking spot' : 'parking spots'} found
        </span>
        <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMobileView('list')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 cursor-pointer ${
              mobileView === 'list'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            <List className="h-3.5 w-3.5" /> List
          </button>
          <button
            type="button"
            onClick={() => setMobileView('map')}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 cursor-pointer ${
              mobileView === 'map'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" /> Map
          </button>
        </div>
      </div>

      {/* Main Split Workspace: List + Interactive Map */}
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-4 sm:px-6 lg:grid-cols-12">
        {/* Listings Column */}
        <div
          className={`flex flex-col gap-3 lg:col-span-5 xl:col-span-5 ${
            mobileView === 'map' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="hidden items-center justify-between lg:flex">
            <h1 className="text-sm font-bold text-slate-800">
              {filteredSpots.length}{' '}
              {filteredSpots.length === 1 ? 'Parking Spot' : 'Parking Spots'}{' '}
              {activeAreaBadge ? `near ${activeAreaBadge}` : 'Available'}
            </h1>
            {activeAnchor && (nearestDistanceKm === null || nearestDistanceKm > 20) && (
              <button
                type="button"
                onClick={handleGenerateNearbyDemoSpots}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" /> Add Demo Spots Here
              </button>
            )}
          </div>

          {filteredSpots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <MapPin className="mx-auto h-9 w-9 text-slate-400" />
              <h2 className="mt-2.5 text-base font-bold text-slate-900">
                No parking spots found in this area yet
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Be the first to list a parking space here, reset your filters, or
                load nearby demo spots to test the portal.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenAddSpot}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" />
                  List Parking Here
                </button>
                {activeAnchor && (
                  <button
                    type="button"
                    onClick={handleGenerateNearbyDemoSpots}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4" />
                    Generate Nearby Demo Spots
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFilters(INITIAL_FILTERS);
                    setSearchAnchor(null);
                    setActiveAreaBadge(null);
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Reset Search
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pb-6 lg:max-h-[calc(100vh-245px)] lg:overflow-y-auto lg:pr-1">
              {filteredSpots.map((spot) => (
                <ParkingCard
                  key={spot.id}
                  spot={spot}
                  user={user}
                  isSelected={spot.id === selectedSpotId}
                  isSaved={savedSpotIds.includes(spot.id)}
                  onSelect={() => handleSelectSpot(spot.id)}
                  onRequireAuthToCall={handleRequireAuthToCall}
                  onCallSpot={handleCallSpot}
                  onToggleSave={handleToggleSave}
                />
              ))}
            </div>
          )}
        </div>

        {/* Interactive Map Column */}
        <div
          className={`lg:sticky lg:top-[82px] lg:col-span-7 xl:col-span-7 ${
            mobileView === 'list' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="h-[68vh] min-h-[420px] lg:h-[calc(100vh-215px)]">
            <ParkingMap
              spots={filteredSpots}
              selectedSpotId={selectedSpotId}
              userLocation={userLocation}
              mapFocus={mapFocus}
              onSelectSpot={(id) => {
                handleSelectSpot(id);
                if (mobileView === 'map') {
                  setMobileView('list');
                }
              }}
            />
          </div>
        </div>
      </main>

      {/* Modals */}
      {authModal.open && (
        <AuthModal
          initialMode={authModal.mode}
          contextMessage={authModal.contextMessage}
          onClose={() => {
            setAuthModal((prev) => ({ ...prev, open: false }));
            setPendingAction(null);
          }}
          onSuccess={handleAuthSuccess}
        />
      )}

      {addSpotModal.open && user && (
        <AddParkingModal
          user={user}
          initialCenter={activeAnchor ?? { lat: 28.6139, lng: 77.209 }}
          editingSpot={addSpotModal.editingSpot}
          onClose={() => setAddSpotModal({ open: false, editingSpot: null })}
          onSubmit={handleSaveSpotForm}
        />
      )}

      {callingSpot && user && (
        <CallModal
          spot={callingSpot}
          callerName={user.name}
          onClose={() => setCallingSpot(null)}
          onDialInitiated={handleDialInitiated}
        />
      )}

      {accountModal.open && user && (
        <AccountModal
          user={user}
          initialTab={accountModal.tab}
          allSpots={spots}
          callHistory={callHistory}
          savedSpotIds={savedSpotIds}
          onClose={() => setAccountModal((prev) => ({ ...prev, open: false }))}
          onAddNewSpot={handleOpenAddSpot}
          onEditSpot={(spot) =>
            setAddSpotModal({ open: true, editingSpot: spot })
          }
          onToggleAvailability={handleToggleAvailability}
          onDeleteSpot={handleDeleteSpot}
          onSelectSpotOnMap={(spot) => handleSelectSpot(spot.id)}
          onCallSpot={handleCallSpot}
          onCloudConfigUpdated={refreshSpots}
          onOpenAdmin={() => setAdminModalOpen(true)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}

      {adminModalOpen && user && user.role === 'admin' && (
        <AdminModal
          currentUser={user}
          allSpots={spots}
          cloudConnected={cloudConnected}
          onClose={() => setAdminModalOpen(false)}
          onAdminToggleSpot={handleAdminToggleSpot}
          onAdminDeleteSpot={handleAdminDeleteSpot}
          onSelectSpotOnMap={(spot) => handleSelectSpot(spot.id)}
          onCloudConfigUpdated={refreshSpots}
          onCurrentUserUpdated={(updated) => setUser(updated)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
