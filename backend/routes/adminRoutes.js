import express from 'express';
import store from '../data/store.js';
import { authorizeRoles, verifyToken } from '../middleware/auth.js';
import {
  BOOKING_STATUSES,
  KARACHI_AREAS,
  ROLES,
  SERVICE_CATEGORIES,
  VERIFICATION_STATUSES,
} from '../config/constants.js';
import { emitToUser } from '../socket.js';
import { sendProviderReviewEmail } from '../config/mailer.js';

const router = express.Router();

router.use(verifyToken, authorizeRoles(ROLES.ADMIN));

/**
 * Admin marketplace overview — bookings grouped by status, category, and area.
 * Intentionally excludes wallet, payments, transactions, and revenue stats per scope.
 */
router.get('/overview', async (_req, res, next) => {
  try {
    const [bookings, users, services, revenue] = await Promise.all([
      store.listBookings({}),
      store.listUsers({}),
      store.listServices({}),
      store.getSimulatedRevenueSummary(),
    ]);

    const byStatus = Object.fromEntries(BOOKING_STATUSES.map((s) => [s, 0]));
    const byCategory = Object.fromEntries(SERVICE_CATEGORIES.map((c) => [c, 0]));
    const byAreaMap = new Map(KARACHI_AREAS.map((a) => [a, 0]));

    for (const b of bookings) {
      byStatus[b.status] = (byStatus[b.status] || 0) + 1;
      byCategory[b.category] = (byCategory[b.category] || 0) + 1;
      byAreaMap.set(b.area, (byAreaMap.get(b.area) || 0) + 1);
    }

    const providers = users.filter((u) => u.role === ROLES.PROVIDER);
    const verifiedProviders = providers.filter(
      (p) => p.providerProfile?.verificationStatus === VERIFICATION_STATUSES.VERIFIED
    );
    const pendingProviders = providers.filter(
      (p) => p.providerProfile?.verificationStatus === VERIFICATION_STATUSES.PENDING
    );
    const customers = users.filter((u) => u.role === ROLES.CUSTOMER);

    const activeBookingsCount =
      (byStatus.Requested || 0) +
      (byStatus.Accepted || 0) +
      (byStatus['On the way'] || 0) +
      (byStatus['In Progress'] || 0);

    // Build 7-day bar chart series from real booking timestamps
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekdayCounts = dayLabels.map((label) => ({ label, count: 0 }));
    for (const b of bookings) {
      const d = new Date(b.createdAt);
      const idx = (d.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
      if (weekdayCounts[idx]) {
        weekdayCounts[idx].count += 1;
      }
    }

    const byArea = Array.from(byAreaMap.entries())
      .map(([area, count]) => ({ area, count }))
      .sort((a, b) => b.count - a.count);

    res.json({
      summary: {
        totalBookings: bookings.length,
        activeBookings: activeBookingsCount,
        completedBookings: byStatus.Completed || 0,
        cancelledBookings: byStatus.Cancelled || 0,
        totalUsers: users.length,
        totalCustomers: customers.length,
        totalProviders: providers.length,
        verifiedProviders: verifiedProviders.length,
        pendingProviders: pendingProviders.length,
        activeServices: services.length,
        totalSimulatedRevenue: revenue.totalSimulatedRevenue,
        paidBookingsCount: revenue.paidBookingsCount,
        unpaidBookingsCount: revenue.unpaidBookingsCount,
      },
      byStatus: BOOKING_STATUSES.map((status) => ({
        status,
        count: byStatus[status] || 0,
      })),
      byCategory: SERVICE_CATEGORIES.map((category) => ({
        category,
        count: byCategory[category] || 0,
      })),
      byArea,
      weekdayCounts,
      recentBookings: bookings.slice(0, 6),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/providers', async (req, res, next) => {
  try {
    const { status } = req.query;
    const providers = await store.listProviders({
      verificationStatus: typeof status === 'string' ? status : undefined,
    });
    res.json({ providers });
  } catch (err) {
    next(err);
  }
});

router.patch('/providers/:id/review', async (req, res, next) => {
  try {
    const { decision, reason = '' } = req.body || {};
    if (!['verify', 'reject'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be either "verify" or "reject".' });
    }

    const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 300) : '';
    const updated = await store.reviewProvider(req.params.id, {
      decision,
      reason: cleanReason,
      adminId: req.user._id,
    });

    if (!updated) {
      return res.status(404).json({ message: 'Provider account not found.' });
    }

    const isVerified = decision === 'verify';
    const notification = await store.createNotification({
      recipientId: updated._id,
      type: isVerified ? 'provider_verified' : 'provider_rejected',
      title: isVerified ? 'Your provider profile is verified' : 'Verification requires updates',
      message: isVerified
        ? `Congratulations ${updated.name}! Your Sahulat Verified Badge is now active across the marketplace.`
        : `Your verification submission was not approved.${cleanReason ? ` Reason: ${cleanReason}` : ' Please upload clear documents and resubmit.'}`,
    });

    emitToUser(updated._id, 'provider:reviewed', { user: updated });
    emitToUser(updated._id, 'notification:new', { notification });

    sendProviderReviewEmail({
      to: updated.email,
      providerName: updated.name,
      verified: isVerified,
      reason: cleanReason,
    }).catch(() => {});

    return res.json({
      message: isVerified
        ? `${updated.name} is now verified.`
        : `${updated.name}'s verification was rejected.`,
      provider: updated,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const { role, search } = req.query;
    const users = await store.listUsers({
      role: typeof role === 'string' ? role : undefined,
      search: typeof search === 'string' ? search : undefined,
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const user = await store.findUserById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    const bookings =
      user.role === ROLES.PROVIDER
        ? await store.listBookings({ providerId: user._id })
        : user.role === ROLES.CUSTOMER
        ? await store.listBookings({ customerId: user._id })
        : [];
    const activeCount = bookings.filter(
      (b) => !['Completed', 'Cancelled'].includes(b.status)
    ).length;
    const completedCount = bookings.filter((b) => b.status === 'Completed').length;

    return res.json({
      user,
      stats: {
        totalBookings: bookings.length,
        activeBookings: activeCount,
        completedBookings: completedCount,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id/toggle-active', async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(403).json({
        message: 'You cannot deactivate your own administrator account.',
      });
    }
    const target = await store.findUserById(req.params.id);
    if (!target) {
      return res.status(404).json({ message: 'User not found.' });
    }
    if (target.role === ROLES.ADMIN) {
      return res.status(403).json({
        message: 'The administrator account cannot be deactivated.',
      });
    }
    const updated = await store.toggleUserActive(req.params.id);
    return res.json({
      message: `${updated.name} is now ${updated.isActive ? 'active' : 'deactivated'}.`,
      user: updated,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/services', async (req, res, next) => {
  try {
    const {
      title = '',
      category = '',
      description = '',
      estimatedDuration = '1–2 hours',
      price = 1500,
      areasCovered = [],
      iconKey = 'wrench',
    } = req.body || {};

    if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 100) {
      return res.status(400).json({ message: 'Service title must be 3–100 characters.' });
    }
    if (!SERVICE_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Please select a valid service category.' });
    }
    if (typeof description !== 'string' || description.trim().length < 10) {
      return res.status(400).json({ message: 'Please provide a brief description (10+ characters).' });
    }

    const validAreas = Array.isArray(areasCovered)
      ? areasCovered.filter((a) => KARACHI_AREAS.includes(a))
      : [];
    if (validAreas.length === 0) {
      return res.status(400).json({ message: 'Select at least one service area.' });
    }

    const allowedIcons = [
      'wrench',
      'wind',
      'droplets',
      'zap',
      'sparkles',
      'stethoscope',
      'heart-pulse',
      'book-open',
      'graduation-cap',
    ];

    const service = await store.createService({
      title: title.trim(),
      category,
      description: description.trim().slice(0, 500),
      estimatedDuration:
        typeof estimatedDuration === 'string' && estimatedDuration.trim()
          ? estimatedDuration.trim().slice(0, 40)
          : '1–2 hours',
      price: Number.isFinite(Number(price)) && Number(price) >= 0 ? Math.round(Number(price)) : 1500,
      areasCovered: validAreas,
      iconKey: allowedIcons.includes(iconKey) ? iconKey : 'wrench',
    });

    return res.status(201).json({ message: 'Service created.', service });
  } catch (err) {
    return next(err);
  }
});

router.delete('/services/:id', async (req, res, next) => {
  try {
    const removed = await store.deleteService(req.params.id);
    if (!removed) {
      return res.status(404).json({ message: 'Service not found.' });
    }
    return res.json({ message: 'Service deleted.' });
  } catch (err) {
    return next(err);
  }
});

export default router;
