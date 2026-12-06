import express from 'express';
import store from '../data/store.js';
import { authorizeRoles, verifyToken } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

/**
 * Public list of reviews for a verified provider.
 */
router.get('/provider/:providerId', async (req, res, next) => {
  try {
    const reviews = await store.listProviderReviews(req.params.providerId);
    return res.json({ reviews });
  } catch (err) {
    return next(err);
  }
});

/**
 * Authenticated customer's reviewed booking IDs.
 */
router.get('/my', verifyToken, authorizeRoles(ROLES.CUSTOMER), async (req, res, next) => {
  try {
    const reviews = await store.listCustomerReviews(req.user._id);
    return res.json({ reviews });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/reviews/:bookingId
 * Allows Customer to submit ONE review once booking.status === 'Completed'.
 * Automatically recalculates provider's averageRating & totalReviews.
 */
router.post('/:bookingId', verifyToken, authorizeRoles(ROLES.CUSTOMER), async (req, res, next) => {
  try {
    const booking = await store.findBookingById(req.params.bookingId);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }
    if (String(booking.customerId) !== String(req.user._id)) {
      return res.status(403).json({
        message: 'Forbidden: you can only review your own bookings.',
      });
    }
    if (booking.status !== 'Completed') {
      return res.status(400).json({
        message: 'You can only submit a review after the service is marked Completed.',
      });
    }

    const rawRating = Number(req.body?.rating);
    const rating = Math.round(rawRating);
    if (!Number.isFinite(rawRating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5 stars.' });
    }

    const comment =
      typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 500) : '';

    const result = await store.createReview({
      bookingId: booking._id,
      customerId: req.user._id,
      providerId: booking.providerId,
      serviceTitle: booking.serviceTitle,
      rating,
      comment,
    });

    if (result.duplicate) {
      return res.status(409).json({
        message: 'You have already submitted a review for this booking.',
      });
    }

    return res.status(201).json({
      message: 'Thank you! Your review has been published.',
      review: result.review,
      providerRating: result.providerRating,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
