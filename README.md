# EV Charging Management System

This README explains how to configure and run the mobile application and Laravel API on a Windows development computer. For Stripe checkout testing, keep each program running in its **own terminal window**. You can minimize the windows, but do not close them or press **Ctrl+C** while testing.

## Requirements

- PHP and Composer
- PostgreSQL
- Node.js and npm
- Expo Go on the mobile phone, or an Android emulator
- ngrok
- Stripe CLI

## One-time setup

### 1. Configure the Laravel backend

Open a terminal in `EVChargingBackend` and install the PHP dependencies:

```powershell
cd EVChargingBackend
composer install
```

Create a local `.env` file from `.env.example` if one does not already exist. In `EVChargingBackend/.env`, configure the PostgreSQL connection for your local database. Example settings:

```dotenv
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=ev_charging
DB_USERNAME=your_postgres_username
DB_PASSWORD=your_postgres_password
```

Create the `ev_charging` database in PostgreSQL first. Keep the real username and password in `.env`; never paste them into this README or commit `.env` to GitHub.

Then run:

```powershell
php artisan key:generate
php artisan optimize:clear
php artisan migrate
```

If Laravel reports that it is using SQLite or cannot find `database.sqlite`, check `DB_CONNECTION` in `.env`, save the file, and run `php artisan optimize:clear` again.

### 2. Configure Stripe test mode

Add your Stripe **test-mode** credentials to `EVChargingBackend/.env`:

```dotenv
STRIPE_KEY=pk_test_your_publishable_key
STRIPE_SECRET=sk_test_your_secret_key
STRIPE_WEBHOOK_SECRET=whsec_value_from_stripe_listen
```

Use your own values. Do not commit these keys or share them publicly. The webhook secret is printed by Stripe CLI when the listener starts; update `STRIPE_WEBHOOK_SECRET` whenever Stripe CLI gives you a new one.

### 3. Configure the mobile app API address

Create `EVChargingApp/.env.local` with the ngrok HTTPS address that will be shown when you start ngrok:

```dotenv
EXPO_PUBLIC_API_URL=https://your-ngrok-host.ngrok-free.app/api
```

Replace `your-ngrok-host.ngrok-free.app` with the actual **Forwarding** address displayed by ngrok. Include `/api` at the end. This address can change when ngrok restarts, so update `.env.local` and restart Expo if it changes. Do not commit `.env.local` if it contains private configuration.

## Run the system

Start PostgreSQL first. Then start each program below in a **separate terminal window**, in this order.

### Terminal 1 — Laravel API

```powershell
cd EVChargingBackend
php artisan serve
```

Laravel should report that it is serving on `http://127.0.0.1:8000` or `http://localhost:8000`.

### Terminal 2 — ngrok tunnel

Run this from a terminal where `ngrok.exe` is available, or use its full path:

```powershell
ngrok.exe http 8000
```

Keep this terminal open. Copy the `https://...` address from the **Forwarding** line into `EVChargingApp/.env.local`, followed by `/api`.

### Terminal 3 — Stripe webhook listener

If you have not authenticated Stripe CLI on this computer before, run `stripe login` once. Then start the listener:

```powershell
stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,refund.updated --forward-to localhost:8000/api/stripe/webhook
```

Stripe CLI displays a `whsec_...` webhook signing secret. Put that value in `STRIPE_WEBHOOK_SECRET` in `EVChargingBackend/.env`, then run `php artisan optimize:clear` in another backend terminal (or restart Laravel) so the new value is loaded. Keep the listener open during checkout.

### Terminal 4 — Expo mobile app

```powershell
cd EVChargingApp
npm install
npx expo start
```

Scan the Expo QR code with Expo Go, or open the app in the Android emulator. If a physical phone cannot reach the Expo server over the current network, stop Expo and restart it with:

```powershell
npx expo start --tunnel
```

After changing `.env.local`, restart Expo so it reloads `EXPO_PUBLIC_API_URL`.

## During a payment test

Keep **PostgreSQL, Laravel, ngrok, Stripe listener, and Expo** running. The app uses ngrok to reach the Laravel API from the phone, while Stripe CLI forwards payment events to Laravel's webhook endpoint. Use Stripe's test payment details only; test mode does not collect real money.

For normal app screens, the backend and Expo must be running. ngrok and the Stripe listener are needed when testing the Stripe checkout and webhook flow.

## Troubleshooting

- **“Could not reach Laravel” in the app:** confirm Laravel and ngrok are running, then check that `.env.local` uses the current ngrok HTTPS address and ends with `/api`.
- **`SQLSTATE` or database connection error:** confirm PostgreSQL is running and check the database name, port, username, password, and `DB_CONNECTION=pgsql` in the backend `.env`; then run `php artisan optimize:clear`.
- **Payment remains pending:** confirm Stripe CLI is running, the `--forward-to` URL is `localhost:8000/api/stripe/webhook`, and `STRIPE_WEBHOOK_SECRET` matches the current listener secret. Clear Laravel's cached configuration or restart Laravel after changing `.env`.
- **Expo QR code cannot open on the phone:** confirm Expo is running and try `npx expo start --tunnel`.
- **ngrok URL changed:** update `EXPO_PUBLIC_API_URL` in `EVChargingApp/.env.local`, then restart Expo.

DLM readings and BESS readings/control requests are software prototype records entered in the app. They do not read or control physical charger or battery hardware.

