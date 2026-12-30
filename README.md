# SmartPark

Needs Node 20.6+ and MongoDB (local or Atlas).

    cd server && cp .env.example .env   # edit the values
    npm install && npm run seed && npm start   # seed DELETES existing SmartPark data
    cd ../client && npm install && npm run dev

Admin login: admin@smartpark.test with your ADMIN_PASSWORD. Customers register in the app.
Tests: `cd server && npm test`

## API (under /api)
POST /register, /login; GET /locations, /locations/:id/slots?start&end;
GET, POST /bookings; POST /bookings/:id/cancel; admin: POST /gate, GET /stats

## Design decisions
- Unique index on (slot, 30-minute block) stops double booking, even under concurrent requests.
- Two roles. A super admin adds little until there are multiple operators.
- Plain CSS; React state instead of extra libraries.
- No fake payments: amounts are calculated, not collected.

## Not built yet
Razorpay and invoices, maps, camera QR scanning, email, reviews, charts, location management UI, super admin, dark mode.
Overstays and no-shows are not handled: a car still inside after its end time does not block the next booking.
