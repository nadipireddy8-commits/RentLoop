# RentLoop

## Run on your computer
1. MySQL: `DROP DATABASE IF EXISTS rentloop; CREATE DATABASE rentloop;`
2. Copy `.env.example` to `.env` and fill it (DB_PASSWORD, JWT_SECRET, ADMIN_EMAILS, CONTACT_PHONE at minimum).
3. `npm install` then `npm run seed` then `npm start` -> http://localhost:3000
4. Register with the email you put in ADMIN_EMAILS: you are admin automatically. Open /admin.html.

> Updating from an earlier version? Drop and recreate the database first (tables changed): `DROP DATABASE rentloop; CREATE DATABASE rentloop;`

## Keys (all optional while testing; the site works without them)
- Google sign-in: GOOGLE_CLIENT_ID (Google Cloud > Credentials > OAuth client ID > Web; add your site URL as an authorised JavaScript origin).
- Payments: RAZORPAY_KEY_ID / KEY_SECRET (Razorpay dashboard > test keys). Webhook URL: <site>/api/bookings/webhook, events payment.captured + order.paid, set RAZORPAY_WEBHOOK_SECRET.
- WhatsApp/SMS: TWILIO_* (WhatsApp sandbox for testing).

## Deploy (Render + hosted MySQL)
Build `npm install`, start `npm start`. Add every .env value in Render > Environment, with NODE_ENV=production, DB_SSL=true, CLIENT_URL=your https URL.
