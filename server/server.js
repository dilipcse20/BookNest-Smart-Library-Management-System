import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import http from 'node:http';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { User, Location, Slot, Booking, Hold } from './models.js';
import { blocks, rank } from './logic.js';

const { MONGO_URI, JWT_SECRET, CLIENT_URL, PORT = 5000 } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error('Set MONGO_URI and JWT_SECRET in server/.env');
const app = express(), server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_URL } });
app.use(helmet(), cors({ origin: CLIENT_URL }), express.json({ limit: '10kb' }));
const fail = (res, status, message) => res.status(status).json({ message });
const session = (u) => ({ token: jwt.sign({ id: u.id, role: u.role }, JWT_SECRET, { expiresIn: '1d' }), name: u.name, role: u.role });
const auth = (role) => (req, res, next) => {
  try { req.user = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET); }
  catch { return fail(res, 401, 'Please log in again'); }
  if (role && req.user.role !== role) return fail(res, 403, 'Not allowed');
  next();
};
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 });

app.post('/api/register', limit, async (req, res) => {
  const { name, email, password } = req.body;
  if (![name, email, password].every((v) => typeof v === 'string') || password.length < 8) return fail(res, 400, 'Enter name, email and a password of 8+ characters');
  res.json(session(await User.create({ name, email, password: await bcrypt.hash(password, 10) })));
});
app.post('/api/login', limit, async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email).toLowerCase() });
  if (!u || !(await bcrypt.compare(String(req.body.password), u.password))) return fail(res, 401, 'Wrong email or password');
  res.json(session(u));
});
app.get('/api/locations', async (req, res) => res.json(await Location.find()));
app.get('/api/locations/:id/slots', async (req, res) => {
  const b = blocks(req.query.start, req.query.end);
  if (!b) return fail(res, 400, 'Choose a future time, up to 24 hours long, on the hour or half hour');
  const slots = await Slot.find({ location: req.params.id }).lean();
  const busy = new Set((await Hold.find({ slot: { $in: slots.map((s) => s._id) }, block: { $in: b } })).map((h) => String(h.slot)));
  res.json(slots.map((s) => ({ ...s, free: !busy.has(String(s._id)) })));
});
app.post('/api/bookings', auth(), async (req, res) => {
  const { location, start, end, vehicle, type, ev, accessible, slotId } = req.body;
  const b = blocks(start, end);
  if (!b || typeof vehicle !== 'string' || !vehicle.trim()) return fail(res, 400, 'Check the time and vehicle number');
  const place = await Location.findById(location);
  if (!place) return fail(res, 404, 'Parking location not found');
  let options = rank(await Slot.find({ location }).lean(), { type, ev, accessible });
  if (slotId) options = options.filter((s) => String(s._id) === slotId);
  for (const slot of options) {
    const id = new mongoose.Types.ObjectId();
    try { await Hold.insertMany(b.map((block) => ({ slot: slot._id, block, booking: id }))); }
    catch (e) { await Hold.deleteMany({ booking: id }); if (e.code === 11000) continue; throw e; }
    try {
      const booking = await Booking.create({ _id: id, user: req.user.id, slot: slot._id, location, vehicle, start, end, amount: (place.rate * b.length) / 2, code: crypto.randomBytes(8).toString('hex') });
      io.emit('changed');
      return res.status(201).json(booking);
    } catch (e) { await Hold.deleteMany({ booking: id }); throw e; }
  }
  fail(res, 409, 'No suitable bay is free for that time');
});
const list = (q) => Booking.find(q).populate('slot location').sort('-createdAt').limit(50);
app.get('/api/bookings', auth(), async (req, res) => res.json(await list({ user: req.user.id })));
app.post('/api/bookings/:id/cancel', auth(), async (req, res) => {
  const x = await Booking.findOneAndUpdate({ _id: req.params.id, user: req.user.id, status: 'booked', start: { $gt: new Date() } }, { status: 'cancelled' });
  if (!x) return fail(res, 409, 'Only bookings that have not started can be cancelled');
  await Hold.deleteMany({ booking: x._id }); io.emit('changed'); res.json({ ok: true });
});
app.post('/api/gate', auth('admin'), async (req, res) => {
  const code = String(req.body.code).trim(), now = new Date();
  let x = await Booking.findOneAndUpdate({ code, status: 'booked', start: { $lte: new Date(+now + 15 * 60000) }, end: { $gt: now } }, { status: 'in', inAt: now });
  if (x) { io.emit('changed'); return res.json({ message: 'Checked in' }); }
  x = await Booking.findOneAndUpdate({ code, status: 'in' }, { status: 'done', outAt: now });
  if (!x) return fail(res, 409, 'Code is invalid, used, cancelled or outside its time');
  await Hold.deleteMany({ booking: x._id }); io.emit('changed'); res.json({ message: 'Checked out' });
});
app.get('/api/stats', auth('admin'), async (req, res) => {
  const [slots, inside, bookings, value] = await Promise.all([Slot.countDocuments(), Booking.countDocuments({ status: 'in' }), Booking.countDocuments({ status: { $ne: 'cancelled' } }),
    Booking.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $group: { _id: null, total: { $sum: '$amount' } } }])]);
  res.json({ 'Total bays': slots, 'Vehicles inside': inside, Bookings: bookings, 'Booked value (₹)': value[0]?.total || 0 });
});
app.use((err, req, res, next) => {
  if (err.code === 11000) return fail(res, 409, 'That email is already registered');
  if (err.name === 'CastError' || err.name === 'ValidationError') return fail(res, 400, 'Invalid input');
  console.error(err); fail(res, 500, 'Something went wrong');
});
await mongoose.connect(MONGO_URI);
await Promise.all([User.init(), Hold.init(), Booking.init()]);
server.listen(PORT, () => console.log(`API on ${PORT}`));
