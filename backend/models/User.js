import mongoose from 'mongoose';
import { ROLES, VERIFICATION_STATUSES } from '../config/constants.js';

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    docType: {
      type: String,
      enum: ['CNIC Front', 'CNIC Back', 'Certificate', 'License', 'Other'],
      default: 'CNIC Front',
    },
    url: { type: String, required: true, trim: true },
    publicId: { type: String, default: '' },
    mimeType: { type: String, default: 'image/jpeg' },
    sizeBytes: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const providerProfileSchema = new mongoose.Schema(
  {
    headline: { type: String, trim: true, maxlength: 140, default: '' },
    bio: { type: String, trim: true, maxlength: 600, default: '' },
    categories: [{ type: String, trim: true }],
    serviceAreas: [{ type: String, trim: true }],
    experienceYears: { type: Number, min: 0, max: 60, default: 1 },
    cnicNumber: { type: String, trim: true, maxlength: 20, default: '' },
    verificationStatus: {
      type: String,
      enum: Object.values(VERIFICATION_STATUSES),
      default: VERIFICATION_STATUSES.UNSUBMITTED,
    },
    rejectionReason: { type: String, trim: true, maxlength: 300, default: '' },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    documents: [documentSchema],
    completedJobsCount: { type: Number, default: 0 },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    totalReviews: { type: Number, default: 0, min: 0 },
    availability: {
      days: {
        type: [String],
        default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      },
      slots: {
        type: [String],
        default: [
          '09:00 AM',
          '10:30 AM',
          '12:00 PM',
          '02:00 PM',
          '04:00 PM',
          '06:00 PM',
        ],
      },
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER,
      index: true,
    },
    phone: { type: String, trim: true, maxlength: 25, default: '' },
    area: { type: String, trim: true, default: 'Gulshan-e-Iqbal' },
    address: { type: String, trim: true, maxlength: 250, default: '' },
    avatarUrl: { type: String, trim: true, default: '' },
    avatarPublicId: { type: String, trim: true, default: '' },
    walletBalance: {
      type: Number,
      default: function defaultWalletBalance() {
        return this.role === ROLES.CUSTOMER ? 5000 : 0;
      },
      min: 0,
    },
    isActive: { type: Boolean, default: true },
    isEmailVerified: { type: Boolean, default: false },
    emailOtpHash: { type: String, default: null, select: false },
    emailOtpExpiresAt: { type: Date, default: null, select: false },
    providerProfile: {
      type: providerProfileSchema,
      default: undefined,
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const obj = this.toObject({ virtuals: true });
  delete obj.passwordHash;
  delete obj.emailOtpHash;
  delete obj.emailOtpExpiresAt;
  delete obj.__v;
  return obj;
};

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
