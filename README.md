# Ms. Craftiful Pins & Stickers

One Node.js API serving three front ends, built from *Ms. Craftiful Pins & Stickers — System Design and Database.docx*:

| Folder | What it is |
| --- | --- |
| `db/ms-craftiful-schema.sql` | Supabase schema: enums, 10 tables, status/payment triggers, tracking-number generator, `create_order()`, views, storage buckets, RLS, seed data |
| `server/` | Node.js + Express + TypeScript REST API, Socket.IO live updates, Expo push |
| `web/` | React (Vite) website: buyer flow **and** owner dashboard (`/owner`) |
| `mobile/` | React Native (Expo) owner-only app |
| `packages/shared/` | Shared TypeScript: API client, data types, price formatting, status labels |

Only the API talks to Supabase (service-role key). Row Level Security is on for every table with no policies, so the public Supabase key reads nothing.

## 1. Database (Supabase)

1. Create a Supabase project.
2. Open `db/ms-craftiful-schema.sql` and replace `change-this-code` (last lines) with the owner's private code.
3. Run the whole file in **SQL Editor**. It creates the tables, triggers, the five storage buckets and the seed data (Sets A–E, the 37 mm pin at PHP 30.00).

## 2. API server

```powershell
npm install                       # from the project root (installs shared, server, web)
copy server\.env.example server\.env
```

Fill in `server/.env`:

- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Project Settings → API
- `OWNER_TOKEN_SECRET`: run `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
- `CORS_ORIGIN`: the website's URL(s)

```powershell
npm run dev:server                # http://localhost:4000
```

## 3. Website

```powershell
npm run dev:web                   # http://localhost:5173 (proxies /api and /socket.io to :4000)
```

For production, run `npm run build:web`. The API then serves `web/dist` itself, so one server hosts both. To host the site somewhere else, set `VITE_API_URL` before building.

The owner gets in by tapping **Track order** and typing the private code instead of a tracking number.

## 4. Owner mobile app (Expo)

```powershell
cd mobile
npm install
copy .env.example .env            # set EXPO_PUBLIC_API_URL to the API (use your PC's LAN IP on a phone)
npx expo start
```

The app asks for the private code once and keeps the 7-day token in secure storage. If the token expires, or the code is changed (Shop → gear icon), it asks again.

**Push notifications** need a development or production build, not Expo Go:

1. `npm i -g eas-cli`, then `eas init` (this writes the `projectId` into `app.json`).
2. Android: create a Firebase project, add an Android app with package `com.mscraftiful.owner`, download `google-services.json` into `mobile/`, add `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`, and upload the FCM V1 service-account key with `eas credentials`.
3. `eas build --profile development --platform android`.

The server sends pushes through Expo's push service, which delivers them via FCM. It does this for new orders, payment proofs and buyer messages.

## How the rules are enforced

- **Prices:** the browser never sends prices. `create_order()` loads each sticker set and pin price from the database and copies it onto the order item. Order items cannot be changed after checkout.
- **Status:** a trigger allows only Pending→Approved/Rejected, Approved→In production, In production→Ready to claim, and Ready to claim→Claimed. Production needs uploaded payment proof, and moving to In production marks the payment verified. Rejecting needs a reason. Every change is written to `order_status_history`.
- **Payment:** while an order is Approved, `payment_status` goes unpaid → submitted → (invalid → submitted …) → verified.
- **Owner code:** bcrypt hash. `/api/access` allows 5 failed tries per 15 minutes per IP. Changing the code bumps `session_version`, which logs out every device.
- **Files:** PNG, JPG, WEBP and PDF only (the catalog and QR take images only), 10 MB max, checked by the file's bytes. Private buckets are served through 1-hour signed links.
- **Tracking numbers:** `MC-XXXX-XXXX` from a 32-character alphabet (about 1.1 trillion combinations).

## Checks

```powershell
npm run typecheck                 # shared + server + web
cd server; npm test               # token, file-type and formatting unit tests
cd mobile; npx tsc --noEmit
```

The SQL was tested on PostgreSQL 16 (PGlite) with a full order from Pending to Claimed, plus the rejection path and every blocked transition.

## Open items

- [ ] Replace `change-this-code` in the SQL seed before running it.
- [ ] Owner uploads the payment QR and account name (e.g. GCash) in Shop → gear icon.
- [ ] Set up EAS and Firebase for mobile push (see above).
