import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const ref = (r) => ({ type: Schema.Types.ObjectId, ref: r, required: true });
export const User = model('User', new Schema({ name: { type: String, required: true }, email: { type: String, required: true, unique: true, lowercase: true }, password: { type: String, required: true }, role: { type: String, enum: ['customer', 'admin'], default: 'customer' } }));
export const Location = model('Location', new Schema({ name: String, city: String, rate: { type: Number, min: 0 } }));
export const Slot = model('Slot', new Schema({ location: ref('Location'), code: String, type: { type: String, enum: ['car', 'bike'] }, ev: Boolean, accessible: Boolean, distance: Number }));
export const Booking = model('Booking', new Schema({ user: ref('User'), slot: ref('Slot'), location: ref('Location'), vehicle: String, start: Date, end: Date, amount: Number, code: { type: String, unique: true }, status: { type: String, enum: ['booked', 'in', 'done', 'cancelled'], default: 'booked' }, inAt: Date, outAt: Date }, { timestamps: true }));
// One document per slot per 30 minutes. The unique index makes double booking impossible.
const hold = new Schema({ slot: ref('Slot'), block: Number, booking: ref('Booking') });
hold.index({ slot: 1, block: 1 }, { unique: true });
export const Hold = model('Hold', hold);
