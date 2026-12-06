import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export const Counter =
  mongoose.models.Counter || mongoose.model('Counter', counterSchema);

export async function getNextBookingTrackingNumber() {
  const year = 2026;
  const counter = await Counter.findByIdAndUpdate(
    `booking_${year}`,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `SH-${year}-${String(counter.seq).padStart(4, '0')}`;
}

export default Counter;
