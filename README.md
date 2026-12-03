# ParkNear — Nearby Parking Finder & Direct Owner Call Portal

**ParkNear** solves a daily real-world commuter problem: finding nearby available parking in crowded areas while letting parking space owners earn from unused spots.

## Key Features

- **Find Nearby Parking**: Search by area, locality, metro, landmark, or city (powered by OpenStreetMap + Nominatim geocoding) or tap **Near Me** (GPS) to sort spots by real distance.
- **Interactive Price-Pin Map**: Live OpenStreetMap view with color-coded price markers (`Available`, `Selected`, `Full`) synced with the listing cards.
- **List Your Parking Space**: Registered owners can publish a spot with pricing (`₹/$/€/£` per hour, day, or month), contact number, exact map pin (click/drag or GPS), vehicle types, slots, amenities, and an optional photo.
- **Registration-Gated Owner Contacts**: Unregistered visitors see masked phone numbers (`+91 •••• •••• 78`). Once registered/signed in, owner contact numbers unlock immediately.
- **Direct Call from Portal**: Registered users can tap **Call Directly** to dial the owner (`tel:` link), copy the number, message on WhatsApp, and track every call in **Call History**.
- **Built-in Admin Dashboard**: View all registered users, moderate any parking spot, inspect portal-wide call logs, export CSV reports, and test/sync your PostgreSQL database.
- **Centralized PostgreSQL Cloud DB (Supabase)**: Works out of the box locally AND connects seamlessly to a free **Supabase PostgreSQL** database (`app_users`, `parking_spots`, `call_logs`) for live multi-user sync on GitHub Pages.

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

## Connecting Supabase PostgreSQL (Free Multi-Device Database)

1. Create a free project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor** in Supabase and run the entire script from [`supabase-schema.sql`](./supabase-schema.sql) (creates `app_users`, `parking_spots`, and `call_logs`).
3. Copy your **Project URL** and **Anon Public Key** from **Project Settings → API**.
4. Either:
   - Paste them inside the portal under **Admin → PostgreSQL / Supabase DB**, click **Save & Connect**, then **Push Local Data to Cloud**, **OR**
   - Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as **GitHub Repository Secrets** (**Settings → Secrets and variables → Actions**) so every visitor on GitHub Pages connects automatically!

## Admin Dashboard Access

- The **first registered account** and the **1-Click Demo Account** automatically get `admin` role and see the **Admin** button in the top navigation bar.
- Any signed-in user can also unlock Admin access under **My Account → Cloud Sync → Unlock Admin Dashboard** using the admin passcode (default: `admin123`, override via `VITE_ADMIN_PASSCODE`).

## Deployment on GitHub Pages (CI/CD)

This repository includes `.github/workflows/deploy.yml`, which automatically runs tests, builds the production bundle, and deploys to **GitHub Pages** on every push to `main`.
