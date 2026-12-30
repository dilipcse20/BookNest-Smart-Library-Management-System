import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Location, Slot, Booking, Hold } from './models.js';
if (!process.env.ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD in .env');
await mongoose.connect(process.env.MONGO_URI);
await Promise.all([User, Location, Slot, Booking, Hold].map((m) => m.deleteMany()));
await User.create({ name: 'Admin', email: 'admin@smartpark.test', role: 'admin', password: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10) });
for (const [name, rate] of [['Hitech City Hub', 40], ['Ameerpet Metro Lot', 30]]) {
  const l = await Location.create({ name, city: 'Hyderabad', rate });
  await Slot.insertMany(Array.from({ length: 16 }, (_, i) => ({ location: l._id, code: `A${i + 1}`, type: i < 12 ? 'car' : 'bike', ev: i === 10, accessible: i === 0, distance: i + 1 })));
}
console.log('Seeded. Admin: admin@smartpark.test');
await mongoose.disconnect();
