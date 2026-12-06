import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema(
  {
    transactionCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
      immutable: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
      index: true,
    },
    trackingNumber: {
      type: String,
      trim: true,
      default: '',
    },
    type: {
      type: String,
      enum: ['Top-up', 'Booking Payment'],
      required: true,
    },
    direction: {
      type: String,
      enum: ['Credit', 'Debit'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      default: 'Sahulat Wallet',
      trim: true,
    },
    status: {
      type: String,
      enum: ['Completed', 'Refunded'],
      default: 'Completed',
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 140,
      unique: true,
      sparse: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
  },
  { timestamps: true }
);

export const Transaction =
  mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
export default Transaction;
