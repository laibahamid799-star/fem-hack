import store from '../data/store.js';
import { ROLES } from '../config/constants.js';
import { emitToRole, emitToUser } from '../socket.js';

const MIN_TOPUP_PKR = 100;
const MAX_TOPUP_PKR = 500000;

/**
 * GET /api/wallet
 * Returns current Customer wallet balance and transaction history.
 */
export async function getWallet(req, res, next) {
  try {
    const summary = await store.getWalletSummary(req.user._id);
    if (!summary) {
      return res.status(404).json({ message: 'Wallet account not found.' });
    }
    return res.json(summary);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/wallet/topup
 * Simulated virtual PKR cash top-up (Customer only). Logs a Credit transaction.
 */
export async function topUpWallet(req, res, next) {
  try {
    const rawAmount = req.body?.amount;
    const amount = Math.round(Number(rawAmount));
    if (!Number.isFinite(amount) || amount < MIN_TOPUP_PKR || amount > MAX_TOPUP_PKR) {
      return res.status(400).json({
        message: `Please enter a valid top-up amount between PKR ${MIN_TOPUP_PKR.toLocaleString()} and PKR ${MAX_TOPUP_PKR.toLocaleString()}.`,
      });
    }

    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim().slice(0, 140)
        : `Simulated cash top-up of PKR ${amount.toLocaleString()}`;

    const result = await store.topUpWallet(req.user._id, amount, note);
    if (!result) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    return res.status(201).json({
      message: `PKR ${amount.toLocaleString()} added to your Sahulat Wallet.`,
      walletBalance: result.walletBalance,
      transaction: result.transaction,
      user: result.user,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/wallet/pay/:bookingId
 * Atomic, idempotent booking payment from internal Sahulat Wallet (Customer owner only).
 * Protects against double-taps, network retries, concurrent calls, and partial crashes.
 */
export async function payBooking(req, res, next) {
  try {
    const bookingId = req.params.bookingId;
    const headerKey = req.headers['x-idempotency-key'];
    const bodyKey = req.body?.idempotencyKey;
    const idempotencyKey = String(headerKey || bodyKey || '').trim();

    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 140) {
      return res.status(400).json({
        message: 'A valid idempotencyKey (x-idempotency-key header or body field) is required to safely process payment.',
      });
    }

    if (!/^[a-zA-Z0-9._:-]+$/.test(idempotencyKey)) {
      return res.status(400).json({
        message: 'Invalid idempotencyKey format.',
      });
    }

    const result = await store.payBookingFromWallet({
      userId: req.user._id,
      bookingId,
      idempotencyKey,
    });

    if (result.error) {
      return res.status(result.status || 400).json({
        message: result.error,
        alreadyPaid: Boolean(result.alreadyPaid),
        transaction: result.transaction || null,
        booking: result.booking || null,
      });
    }

    // If this was a fresh payment (not an idempotent replay), notify provider & sync live views
    if (!result.idempotentReplay && result.booking) {
      const b = result.booking;
      try {
        if (b.providerId) {
          const providerNotif = await store.createNotification({
            recipientId: b.providerId,
            type: 'status_updated',
            title: `Payment received: ${b.trackingNumber}`,
            message: `${req.user.name} paid PKR ${Number(b.amount ?? result.transaction?.amount ?? 0).toLocaleString()} via Sahulat Wallet for ${b.serviceTitle}.`,
            bookingId: b._id,
            trackingNumber: b.trackingNumber,
          });
          emitToUser(b.providerId, 'notification:new', { notification: providerNotif });
        }
        emitToUser(b.customerId, 'booking:updated', { booking: b });
        if (b.providerId) emitToUser(b.providerId, 'booking:updated', { booking: b });
        emitToRole(ROLES.ADMIN, 'booking:updated', { booking: b });
      } catch (notifyErr) {
        console.warn('[Sahulat Wallet] Post-payment notification warning:', notifyErr?.message);
      }
    }

    return res.status(200).json({
      message: result.idempotentReplay
        ? 'Payment already processed for this request. Returning existing receipt.'
        : `Payment of PKR ${Number(result.transaction.amount).toLocaleString()} completed via Sahulat Wallet.`,
      idempotentReplay: Boolean(result.idempotentReplay),
      walletBalance: result.walletBalance,
      booking: result.booking,
      transaction: result.transaction,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/wallet/receipt/:bookingId
 * Returns the paid booking and matching Transaction receipt.
 * Accessible strictly to booking customer, assigned provider, or Admin.
 */
export async function getReceipt(req, res, next) {
  try {
    const data = await store.getBookingReceipt(req.params.bookingId);
    if (!data || !data.booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const { booking, transaction } = data;
    const isAdmin = req.user.role === ROLES.ADMIN;
    const isOwner = String(booking.customerId) === String(req.user._id);
    const isProvider = String(booking.providerId) === String(req.user._id);

    if (!isAdmin && !isOwner && !isProvider) {
      return res.status(403).json({
        message: 'Forbidden: you do not have access to this receipt.',
      });
    }

    if (booking.paymentStatus !== 'Paid' || !transaction) {
      return res.status(404).json({
        message: 'No payment receipt found yet. This booking is still Unpaid.',
      });
    }

    return res.json({
      receipt: {
        booking,
        transaction,
      },
    });
  } catch (err) {
    return next(err);
  }
}
