import mongoose from 'mongoose';
import { SERVICE_CATEGORIES } from '../config/constants.js';

const serviceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: {
      type: String,
      enum: SERVICE_CATEGORIES,
      required: true,
      index: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    estimatedDuration: { type: String, required: true, trim: true, default: '1–2 hours' },
    price: { type: Number, default: 1500, min: 0 },
    areasCovered: [{ type: String, trim: true }],
    iconKey: { type: String, default: 'wrench' },
    checklist: [{ type: String, trim: true }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Service =
  mongoose.models.Service || mongoose.model('Service', serviceSchema);
export default Service;
