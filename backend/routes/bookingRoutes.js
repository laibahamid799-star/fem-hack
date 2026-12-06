import express from 'express';
import store from '../data/store.js';
import {
  authorizeRoles,
  requireBookingAccess,
  verifyToken,
} from '../middleware/auth.js';
import {
  BOOKING_STATUSES,
  KARACHI_AREAS,
  ROLES,
  STATUS_TRANSITIONS,
  VERIFICATION_STATUSES,
  WEEK_DAYS,
} from '../config/constants.js';
import { emitToRole, emitToUser } from '../socket.js';
import { sendBookingStatusEmail, sendNewBookingEmail } from '../config/mailer.js';

const router = express.Router();

/**
 * Limited public tracking lookup by tracking number (e.g., SH-2026-0001).
 * Exposes non-sensitive status timeline only (no phone, email, or full street address).
 */
router.get('/track/:trackingNumber', async (req, res, next) => {
  try {
    const booking = await store.findBookingByTracking(req.params.trackingNumber);
    if (!booking) {
      return res.status(404).json({ message: 'No booking found for that tracking number.' });
    }
    return res.json({
      tracking: {
        trackingNumber: booking.trackingNumber,
        serviceTitle: booking.serviceTitle,
        category: booking.category,
        area: booking.area,
        scheduledDate: booking.scheduledDate,
        scheduledTime: booking.scheduledTime,
        status: booking.status,
        providerName: booking.provider?.name || 'Assigned Specialist',
        providerVerified: booking.provider?.verificationStatus === VERIFICATION_STATUSES.VERIFIED,
        statusHistory: booking.statusHistory.map((h) => ({
          status: h.status,
          role: h.role,
          timestamp: h.timestamp,
          note: h.note,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// All remaining booking routes require JWT auth
router.use(verifyToken);

/**
 * List bookings scoped strictly by caller role & ownership.
 */
router.get('/', async (req, res, next) => {
  try {
    const { status, category, area, search } = req.query;
    const filters = {
      status: typeof status === 'string' ? status : undefined,
      category: typeof category === 'string' ? category : undefined,
      area: typeof area === 'string' ? area : undefined,
      search: typeof search === 'string' ? search : undefined,
    };

    if (req.user.role === ROLES.CUSTOMER) {
      filters.customerId = req.user._id;
    } else if (req.user.role === ROLES.PROVIDER) {
      filters.providerId = req.user._id;
    }
    // Admin receives all filtered bookings

    const bookings = await store.listBookings(filters);
    return res.json({ bookings });
  } catch (err) {
    return next(err);
  }
});

/**
 * Create a new booking (Customer only). Must target a VERIFIED provider.
 */
router.post('/', authorizeRoles(ROLES.CUSTOMER), async (req, res, next) => {
  try {
    const {
      serviceId,
      providerId,
      area,
      address,
      scheduledDate,
      scheduledTime,
      notes = '',
    } = req.body || {};

    if (!serviceId || !providerId) {
      return res.status(400).json({ message: 'Service and verified provider are required.' });
    }
    if (!area || !KARACHI_AREAS.includes(area)) {
      return res.status(400).json({ message: 'Please select a valid service area.' });
    }
    if (typeof address !== 'string' || address.trim().length < 6 || address.trim().length > 300) {
      return res.status(400).json({ message: 'Please enter a complete street address (6–300 chars).' });
    }
    if (typeof scheduledDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate.trim())) {
      return res.status(400).json({ message: 'Please select a valid date (YYYY-MM-DD).' });
    }
    if (typeof scheduledTime !== 'string' || scheduledTime.trim().length < 3) {
      return res.status(400).json({ message: 'Please select a preferred time slot.' });
    }

    const service = await store.findServiceById(serviceId);
    if (!service || !service.isActive) {
      return res.status(404).json({ message: 'Selected service was not found.' });
    }

    const provider = await store.findUserById(providerId);
    if (!provider || provider.role !== ROLES.PROVIDER || !provider.isActive) {
      return res.status(404).json({ message: 'Selected provider was not found.' });
    }
    if (provider.providerProfile?.verificationStatus !== VERIFICATION_STATUSES.VERIFIED) {
      return res.status(400).json({
        message: 'Only verified providers can receive bookings on Sahulat.',
      });
    }

    // Check provider's configured availability schedule (if customized)
    const avail = provider.providerProfile?.availability;
    const cleanDate = scheduledDate.trim();
    const cleanTime = scheduledTime.trim();
    if (avail?.days?.length > 0) {
      const [y, m, d] = cleanDate.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayName = WEEK_DAYS[(dt.getUTCDay() + 6) % 7];
      if (!avail.days.includes(dayName)) {
        return res.status(409).json({
          message: `${provider.name} is not available on ${dayName}. Please pick another date.`,
        });
      }
    }
    if (avail?.slots?.length > 0 && !avail.slots.includes(cleanTime)) {
      return res.status(409).json({
        message: `${provider.name} does not offer the ${cleanTime} slot. Please select an open slot.`,
      });
    }

    // Strict slot conflict prevention: block double-booking same provider + date + time slot
    const conflict = await store.isSlotBooked({
      providerId: provider._id,
      scheduledDate: cleanDate,
      scheduledTime: cleanTime,
    });
    if (conflict) {
      return res.status(409).json({
        message: 'This time slot is already booked for this provider. Please select another slot.',
      });
    }

    const booking = await store.createBooking(
      {
        customerId: req.user._id,
        providerId: provider._id,
        serviceId: service._id,
        serviceTitle: service.title,
        category: service.category,
        area,
        address: address.trim(),
        scheduledDate: scheduledDate.trim(),
        scheduledTime: scheduledTime.trim(),
        notes: typeof notes === 'string' ? notes.trim().slice(0, 500) : '',
        amount: typeof service.price === 'number' && service.price >= 0 ? service.price : 1500,
      },
      req.user
    );

    // Persist notification for assigned provider
    const providerNotification = await store.createNotification({
      recipientId: provider._id,
      type: 'booking_created',
      title: `New job request: ${booking.trackingNumber}`,
      message: `${req.user.name} booked ${service.title} in ${area} for ${booking.scheduledDate} at ${booking.scheduledTime}.`,
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });

    // Real-time Socket.IO emits
    emitToUser(provider._id, 'booking:created', { booking });
    emitToUser(provider._id, 'notification:new', { notification: providerNotification });
    emitToRole(ROLES.ADMIN, 'booking:created', { booking });

    // Non-blocking email alert to assigned provider
    sendNewBookingEmail({
      to: provider.email,
      providerName: provider.name,
      customerName: req.user.name,
      booking,
    }).catch(() => {});

    return res.status(201).json({
      message: `Booking ${booking.trackingNumber} created successfully.`,
      booking,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Get single booking (ownership checked by requireBookingAccess)
 */
router.get('/:id', requireBookingAccess, (req, res) => {
  res.json({ booking: req.booking });
});

/**
 * Update booking lifecycle status (append-only immutable statusHistory).
 */
router.patch('/:id/status', requireBookingAccess, async (req, res, next) => {
  try {
    const { status, note = '' } = req.body || {};

    // Explicitly block attempts to send a replacement statusHistory array
    if ('statusHistory' in (req.body || {})) {
      return res.status(403).json({
        message: 'Forbidden: statusHistory is immutable and managed exclusively by the server.',
      });
    }

    if (typeof status !== 'string' || !BOOKING_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid booking status.' });
    }

    const booking = req.booking;
    const allowedNext = STATUS_TRANSITIONS[booking.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Cannot transition booking from "${booking.status}" to "${status}".`,
      });
    }

    // Role-specific transition rules
    if (req.user.role === ROLES.CUSTOMER) {
      if (status !== 'Cancelled') {
        return res.status(403).json({
          message: 'Customers can only cancel active bookings before completion.',
        });
      }
      if (!['Requested', 'Accepted'].includes(booking.status)) {
        return res.status(400).json({
          message: 'Bookings can only be cancelled by the customer while Requested or Accepted.',
        });
      }
    }

    if (req.user.role === ROLES.PROVIDER) {
      if (req.user.providerProfile?.verificationStatus !== VERIFICATION_STATUSES.VERIFIED) {
        return res.status(403).json({
          message: 'Only verified providers can progress booking statuses.',
        });
      }
    }

    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : '';
    const updated = await store.appendBookingStatus(booking._id, {
      status,
      note: cleanNote || `Status updated to ${status} by ${req.user.name}.`,
      actor: req.user,
    });

    // Determine who should receive the notification
    const recipients = new Set();
    if (String(updated.customerId) !== String(req.user._id)) {
      recipients.add(String(updated.customerId));
    }
    if (String(updated.providerId) !== String(req.user._id)) {
      recipients.add(String(updated.providerId));
    }

    for (const recipientId of recipients) {
      const notification = await store.createNotification({
        recipientId,
        type: 'status_updated',
        title: `${updated.trackingNumber} is now ${status}`,
        message: `${req.user.name} (${req.user.role}) updated ${updated.serviceTitle} to ${status}.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
        bookingId: updated._id,
        trackingNumber: updated.trackingNumber,
      });
      emitToUser(recipientId, 'booking:updated', { booking: updated });
      emitToUser(recipientId, 'notification:new', { notification });

      const recipientObj =
        recipientId === String(updated.customerId) ? updated.customer : updated.provider;
      if (recipientObj?.email) {
        sendBookingStatusEmail({
          to: recipientObj.email,
          recipientName: recipientObj.name,
          booking: updated,
          status,
          note: cleanNote,
          actorName: req.user.name,
        }).catch(() => {});
      }
    }

    emitToUser(req.user._id, 'booking:updated', { booking: updated });
    emitToRole(ROLES.ADMIN, 'booking:updated', { booking: updated });

    return res.json({
      message: `Booking ${updated.trackingNumber} updated to ${status}.`,
      booking: updated,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Explicit immutability guards — reject any API attempt to edit or delete statusHistory entries.
 */
function blockImmutableHistory(_req, res) {
  return res.status(403).json({
    message: 'Forbidden: Booking statusHistory entries are immutable and can never be edited or deleted.',
  });
}

router.put('/:id/history', requireBookingAccess, blockImmutableHistory);
router.patch('/:id/history', requireBookingAccess, blockImmutableHistory);
router.delete('/:id/history', requireBookingAccess, blockImmutableHistory);
router.put('/:id/history/:entryId', requireBookingAccess, blockImmutableHistory);
router.patch('/:id/history/:entryId', requireBookingAccess, blockImmutableHistory);
router.delete('/:id/history/:entryId', requireBookingAccess, blockImmutableHistory);

export default router;
