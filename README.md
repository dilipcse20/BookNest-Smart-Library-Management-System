# SmartPark: Car Parking Management System

A MERN web app for reserving parking bays. Drivers pick a time, book a bay and receive a QR pass. An admin checks vehicles in and out with the booking code. Bay availability updates live.

## Features

**Customer**
- Register and log in
- Choose a location, arrival time, departure time and vehicle type (car or bike)
- Request an EV charging bay or an accessible bay
- Pick a bay from the layout, or get the suitable bay nearest the entrance
- View bookings with a QR code and booking code
- Cancel a booking before its start time

**Admin**
- Check a vehicle in or out by entering the booking code
- See total bays, vehicles inside, booking count and booked value

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, Vite, plain CSS, qrcode, socket.io-client |
| Backend | Node.js, Express 5, Socket.IO |
| Database | MongoDB with Mongoose |
| Security | JWT, bcryptjs, Helmet, CORS, rate limiting |
| Testing | Node's built-in test runner |

## Project structure

```
smartpark/
├── server/
│   ├── server.js        API routes, auth, live updates
│   ├── models.js        Database schemas
│   ├── logic.js         Time blocks and bay ranking
│   ├── logic.test.js    Unit tests
│   ├── seed.js          Demo data
│   └── .env.example
├── client/
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx     All screens
│       └── style.css
└── README.md
```

## Setup

### Requirements
- Node.js 20.6 or newer
- MongoDB, installed locally or on MongoDB Atlas

### 1. Backend

```bash
cd server
cp .env.example .env     # then edit the values
npm install
npm run seed
npm start
```

**Warning:** `npm run seed` deletes all existing users, locations, bays and bookings in the configured database.

| Variable | Purpose | Example |
|---|---|---|
| `MONGO_URI` | Database connection | `mongodb://127.0.0.1:27017/smartpark` |
| `JWT_SECRET` | Signs login tokens | a long random string |
| `CLIENT_URL` | Allowed frontend origin | `http://localhost:5173` |
| `PORT` | API port | `5000` |
| `ADMIN_PASSWORD` | Admin password set by the seed script | choose your own |

Never commit `.env`.

### 2. Frontend

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. If the API is not at `http://localhost:5000`, set `VITE_API_URL` in `client/.env`.

## Demo data

- Admin: `admin@smartpark.test` with your `ADMIN_PASSWORD`
- Locations in Hyderabad: Hitech City Hub (₹40/hour) and Ameerpet Metro Lot (₹30/hour)
- 16 bays per location: A1–A12 for cars (A1 accessible, A11 EV) and A13–A16 for bikes

Customers create their own accounts in the app.

## Booking rules

- Times must be on the hour or half hour.
- A booking lasts up to 24 hours.
- The price is the hourly rate multiplied by the duration.
- Accessible and EV bays are given only to drivers who request them.
- Check-in is allowed from 15 minutes before the start until the end time.
- The same code checks the vehicle out. After that it cannot be used again.
- Login tokens expire after one day.
- Register and login share a limit of 30 requests per 15 minutes per IP address.

## How double booking is prevented

Each booking is split into 30-minute blocks. Every block is saved as a `Hold` document with a unique index on `(slot, block)`.

If two people request the same bay and time, the database accepts only one. The other request removes its partial holds and tries the next suitable bay. If none is free, the API returns `409`.

## Database collections

| Collection | Main fields |
|---|---|
| User | name, email, hashed password, role |
| Location | name, city, rate |
| Slot | location, code, type, ev, accessible, distance |
| Booking | user, slot, location, vehicle, start, end, amount, code, status, inAt, outAt |
| Hold | slot, block, booking |

Booking status moves from `booked` to `in` to `done`, or from `booked` to `cancelled`.

## API reference

All paths start with `/api`. Protected routes need `Authorization: Bearer <token>`.

| Method | Path | Access | Body or query |
|---|---|---|---|
| POST | `/register` | Public | `name`, `email`, `password` (8+ characters) |
| POST | `/login` | Public | `email`, `password` |
| GET | `/locations` | Public | none |
| GET | `/locations/:id/slots` | Public | `start`, `end` |
| GET | `/bookings` | Logged in | none (latest 50) |
| POST | `/bookings` | Logged in | `location`, `start`, `end`, `vehicle`, `type`, `ev`, `accessible`, optional `slotId` |
| POST | `/bookings/:id/cancel` | Booking owner | none |
| POST | `/gate` | Admin | `code` |
| GET | `/stats` | Admin | none |

Example booking request:

```json
{
  "location": "<locationId>",
  "start": "2027-01-05T04:30:00.000Z",
  "end": "2027-01-05T06:30:00.000Z",
  "vehicle": "TS09AB1234",
  "type": "car",
  "ev": false,
  "accessible": false
}
```

The server sends a Socket.IO `changed` event after a booking, cancellation, check-in or check-out, and screens reload their data.

## Testing

```bash
cd server
npm test
```

The unit tests cover time-block validation and bay ranking. They do not cover the API or database.

Manual checks:
1. Book a bay as a customer.
2. Open a second browser window and confirm that bay shows as unavailable for the same time.
3. Book a slot starting at the next half hour, then check it in and out as admin.
4. Cancel a future booking and confirm the bay becomes free.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Set MONGO_URI and JWT_SECRET` | Create `server/.env` |
| Database connection error | Start MongoDB, or check the Atlas connection string and IP access list |
| Requests blocked by CORS | Make `CLIENT_URL` match the frontend address exactly |
| No locations in the list | Run `npm run seed` |

## Limitations

- Fees are calculated but not collected.
- Overstays and no-shows are not handled.
- Admins cannot manage locations or bays from the app.

## Planned improvements

- Admin location and bay management
- Razorpay test mode and invoices
- Camera-based QR scanning
- Maps and location search
- Email notifications, reviews and analytics charts
- API tests