# ParkNear — Nearby Parking Finder & Direct Owner Call Portal

**ParkNear** solves a daily real-world commuter problem: finding nearby available parking in crowded areas while letting parking space owners earn from unused spots.

## Key Features

- **Find Nearby Parking**: Search by area, locality, metro, landmark, or city (powered by OpenStreetMap + Nominatim geocoding) or tap **Near Me** (GPS) to sort spots by real distance.
- **Interactive Price-Pin Map**: Live OpenStreetMap view with color-coded price markers (`Available`, `Selected`, `Full`) synced with the listing cards.
- **List Your Parking Space**: Registered owners can publish a spot with pricing (`₹/$/€/£` per hour, day, or month), contact number, exact map pin (click/drag or GPS), vehicle types, slots, amenities, and an optional photo.
- **Registration-Gated Owner Contacts**: Unregistered visitors see masked phone numbers (`+91 •••• •••• 78`). Once registered/signed in, owner contact numbers unlock immediately.
- **Direct Call from Portal**: Registered users can tap **Call Directly** to dial the owner (`tel:` link), copy the number, message on WhatsApp, and track every call in **Call History**.
- **Works Offline + Optional Cloud Sync**: Persists locally in the browser out of the box and supports optional multi-device sync via [Supabase](https://supabase.com/) using `supabase-schema.sql`.

## Local Development

```bash
npm install
npm run dev
```

## Automated Tests & Production Build

```bash
npm test
npm run build
```

## Deployment on GitHub Pages (CI/CD)

This repository includes `.github/workflows/deploy.yml`, which automatically runs tests, builds the production bundle, and deploys to **GitHub Pages** on every push to `main`.

1. Push this repository to GitHub on the `main` branch.
2. In your GitHub repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Your portal will be live at `https://<your-username>.github.io/<repo-name>/`.
