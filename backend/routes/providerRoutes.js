import express from 'express';
import store from '../data/store.js';
import { authorizeRoles, verifyToken } from '../middleware/auth.js';
import { uploadBufferToStorage, uploadMiddleware } from '../config/cloudinary.js';
import {
  KARACHI_AREAS,
  ROLES,
  SERVICE_CATEGORIES,
  STANDARD_TIME_SLOTS,
  WEEK_DAYS,
} from '../config/constants.js';
import { emitToRole } from '../socket.js';

const router = express.Router();

const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Public/authenticated lookup of a provider's configured schedule + already-booked slots for a date.
 * Used by Customer booking UI to show live open/booked slots and prevent double-booking.
 */
router.get('/:id/slots', async (req, res, next) => {
  try {
    const provider = await store.findUserById(req.params.id);
    if (!provider || provider.role !== ROLES.PROVIDER || !provider.isActive) {
      return res.status(404).json({ message: 'Provider not found.' });
    }
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const availability = {
      days:
        provider.providerProfile?.availability?.days?.length > 0
          ? provider.providerProfile.availability.days
          : DEFAULT_DAYS,
      slots:
        provider.providerProfile?.availability?.slots?.length > 0
          ? provider.providerProfile.availability.slots
          : [...STANDARD_TIME_SLOTS],
    };

    const bookedSlots = /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? await store.getBookedSlotsForDate({ providerId: provider._id, scheduledDate: date })
      : [];

    let dayName = '';
    let isDayAvailable = true;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const [y, m, d] = date.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const idx = (dt.getUTCDay() + 6) % 7; // Mon=0..Sun=6
      dayName = WEEK_DAYS[idx];
      isDayAvailable = availability.days.includes(dayName);
    }

    return res.json({
      providerId: provider._id,
      date,
      dayName,
      isDayAvailable,
      availability,
      bookedSlots,
    });
  } catch (err) {
    return next(err);
  }
});

router.use(verifyToken, authorizeRoles(ROLES.PROVIDER));

router.get('/profile', async (req, res) => {
  res.json({ user: req.user });
});

/**
 * PATCH /api/providers/availability
 * Lets a Provider toggle their available weekdays and daily time slots.
 */
router.patch('/availability', async (req, res, next) => {
  try {
    const { days = [], slots = [] } = req.body || {};
    const validDays = Array.isArray(days)
      ? [...new Set(days.filter((d) => WEEK_DAYS.includes(d)))]
      : [];
    const validSlots = Array.isArray(slots)
      ? [...new Set(slots.filter((s) => STANDARD_TIME_SLOTS.includes(s)))]
      : [];

    if (validDays.length === 0) {
      return res.status(400).json({ message: 'Select at least one available day of the week.' });
    }
    if (validSlots.length === 0) {
      return res.status(400).json({ message: 'Select at least one available time slot.' });
    }

    const updated = await store.updateProviderAvailability(req.user._id, {
      days: validDays,
      slots: validSlots,
    });
    if (!updated) {
      return res.status(404).json({ message: 'Provider account not found.' });
    }

    return res.json({
      message: 'Availability schedule saved.',
      user: updated,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Provider onboarding & verification application with Multer memoryStorage -> Cloudinary uploads.
 */
router.post('/apply', (req, res, next) => {
  uploadMiddleware.array('documents', 5)(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ message: uploadErr.message || 'File upload failed.' });
    }

    try {
      const {
        headline = '',
        bio = '',
        cnicNumber = '',
        experienceYears = 1,
        categories = '[]',
        serviceAreas = '[]',
        docTypes = '[]',
        docTitles = '[]',
      } = req.body || {};

      let parsedCategories = [];
      let parsedAreas = [];
      let parsedDocTypes = [];
      let parsedDocTitles = [];

      try {
        parsedCategories = Array.isArray(categories) ? categories : JSON.parse(categories);
      } catch {
        parsedCategories = [];
      }
      try {
        parsedAreas = Array.isArray(serviceAreas) ? serviceAreas : JSON.parse(serviceAreas);
      } catch {
        parsedAreas = [];
      }
      try {
        parsedDocTypes = Array.isArray(docTypes) ? docTypes : JSON.parse(docTypes);
      } catch {
        parsedDocTypes = [];
      }
      try {
        parsedDocTitles = Array.isArray(docTitles) ? docTitles : JSON.parse(docTitles);
      } catch {
        parsedDocTitles = [];
      }

      const validCategories = parsedCategories.filter((c) => SERVICE_CATEGORIES.includes(c));
      const validAreas = parsedAreas.filter((a) => KARACHI_AREAS.includes(a));

      if (typeof headline !== 'string' || headline.trim().length < 5) {
        return res.status(400).json({ message: 'Please provide a brief service headline.' });
      }
      if (validCategories.length === 0) {
        return res.status(400).json({ message: 'Select at least one service category.' });
      }
      if (validAreas.length === 0) {
        return res.status(400).json({ message: 'Select at least one service area.' });
      }

      const existingDocs = req.user.providerProfile?.documents || [];
      const files = req.files || [];

      if (existingDocs.length === 0 && files.length === 0) {
        return res.status(400).json({
          message: 'Please upload at least one verification document (CNIC or certificate).',
        });
      }

      const allowedDocTypes = ['CNIC Front', 'CNIC Back', 'Certificate', 'License', 'Other'];
      const uploadedDocs = [];

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const uploaded = await uploadBufferToStorage(file, 'sahulat/provider-docs');
        const requestedType = parsedDocTypes[i];
        const docType = allowedDocTypes.includes(requestedType) ? requestedType : 'CNIC Front';
        const rawTitle = parsedDocTitles[i] || file.originalname || `${docType} Document`;
        uploadedDocs.push({
          title: String(rawTitle).trim().slice(0, 120),
          docType,
          url: uploaded.url,
          publicId: uploaded.publicId,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
        });
      }

      const exp = Math.max(0, Math.min(60, Number(experienceYears) || 1));

      const updatedUser = await store.updateProviderApplication(
        req.user._id,
        {
          headline: headline.trim().slice(0, 140),
          bio: typeof bio === 'string' ? bio.trim().slice(0, 600) : '',
          cnicNumber: typeof cnicNumber === 'string' ? cnicNumber.trim().slice(0, 20) : '',
          experienceYears: exp,
          categories: validCategories,
          serviceAreas: validAreas,
        },
        uploadedDocs
      );

      // Notify all Admin users about the verification request
      const admins = await store.listAdmins();
      for (const admin of admins) {
        const notification = await store.createNotification({
          recipientId: admin._id,
          type: 'provider_submitted',
          title: 'Provider verification submitted',
          message: `${req.user.name} submitted ${uploadedDocs.length || existingDocs.length} verification document(s) for review.`,
        });
        emitToRole(ROLES.ADMIN, 'notification:new', { notification });
      }

      emitToRole(ROLES.ADMIN, 'provider:submitted', { provider: updatedUser });

      return res.json({
        message: 'Verification application submitted. An administrator will review your documents shortly.',
        user: updatedUser,
      });
    } catch (err) {
      return next(err);
    }
  });
});

export default router;
