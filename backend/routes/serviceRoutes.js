import express from 'express';
import store from '../data/store.js';
import {
  BOOKING_STATUSES,
  KARACHI_AREAS,
  SERVICE_CATEGORIES,
} from '../config/constants.js';

const router = express.Router();

router.get('/meta', (_req, res) => {
  res.json({
    categories: SERVICE_CATEGORIES,
    areas: KARACHI_AREAS,
    statuses: BOOKING_STATUSES,
  });
});

router.get('/', async (req, res, next) => {
  try {
    const { category, area, search } = req.query;
    const services = await store.listServices({ category, area, search });
    res.json({ services });
  } catch (err) {
    next(err);
  }
});

/**
 * Public listing of VERIFIED providers for the Home Page and Booking selection flow.
 * Strips sensitive CNIC numbers and private document URLs from public responses.
 */
router.get('/providers', async (req, res, next) => {
  try {
    const { category, area } = req.query;
    const providers = await store.listProviders({
      verifiedOnly: true,
      category,
      area,
    });

    const publicProviders = providers.map((p) => ({
      _id: p._id,
      name: p.name,
      area: p.area,
      avatarUrl: p.avatarUrl || '',
      headline: p.providerProfile?.headline || 'Verified Service Specialist',
      bio: p.providerProfile?.bio || '',
      categories: p.providerProfile?.categories || [],
      serviceAreas: p.providerProfile?.serviceAreas || [],
      experienceYears: p.providerProfile?.experienceYears || 1,
      verificationStatus: p.providerProfile?.verificationStatus || 'verified',
      verifiedAt: p.providerProfile?.verifiedAt || null,
      completedJobsCount: p.providerProfile?.completedJobsCount || 0,
      averageRating: Number(p.providerProfile?.averageRating || 0),
      totalReviews: Number(p.providerProfile?.totalReviews || 0),
      availability: p.providerProfile?.availability || {
        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        slots: ['09:00 AM', '10:30 AM', '12:00 PM', '02:00 PM', '04:00 PM', '06:00 PM'],
      },
    }));

    res.json({ providers: publicProviders });
  } catch (err) {
    next(err);
  }
});

export default router;
