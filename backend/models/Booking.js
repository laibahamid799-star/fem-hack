import mongoose from 'mongoose';
import { BOOKING_STATUSES, ROLES, SERVICE_CATEGORIES } from '../config/constants.js';

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      required: true,
      immutable: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    updatedByName: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      required: true,
      immutable: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true,
      immutable: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
      immutable: true,
    },
  },
  { _id: true }
);

const bookingSchema = new mongoose.Schema(
  {
    trackingNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      immutable: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    serviceTitle: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: SERVICE_CATEGORIES,
      required: true,
      index: true,
    },
    area: { type: String, required: true, trim: true, index: true },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    scheduledDate: { type: String, required: true, trim: true },
    scheduledTime: { type: String, required: true, trim: true },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'Requested',
      index: true,
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    amount: {
      type: Number,
      required: true,
      default: 1500,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['Unpaid', 'Paid'],
      default: 'Unpaid',
      index: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Guard against tampering with existing statusHistory entries via update queries
function blockHistoryTampering(next) {
  const update = this.getUpdate() || {};
  const forbiddenKeys = ['$set', '$unset', '$pull', '$pullAll', '$pop'];
  for (const op of forbiddenKeys) {
    if (update[op]) {
      const keys = Object.keys(update[op]);
      if (keys.some((k) => k === 'statusHistory' || k.startsWith('statusHistory.'))) {
        return next(
          new Error('Booking statusHistory is immutable and cannot be edited or deleted.')
        );
      }
    }
  }
  return next();
}

bookingSchema.pre('findOneAndUpdate', blockHistoryTampering);
bookingSchema.pre('updateOne', blockHistoryTampering);
bookingSchema.pre('updateMany', blockHistoryTampering);

export const Booking =
  mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
export default Booking;
