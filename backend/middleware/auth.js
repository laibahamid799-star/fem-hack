import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import store from '../data/store.js';
import { ROLES } from '../config/constants.js';

// Read JWT_SECRET from process.env; use an in-memory random fallback only in dev/preview when unset
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  return EPHEMERAL_SECRET;
}

export function signToken(user) {
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      role: user.role,
      email: user.email,
      name: user.name,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export function verifyJwtString(token) {
  return jwt.verify(token, getJwtSecret());
}

/**
 * Recursively reject MongoDB operator injection keys (starting with '$' or containing '.')
 */
export function hasUnsafeKeys(value) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(hasUnsafeKeys);
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) {
      return true;
    }
    if (hasUnsafeKeys(value[key])) return true;
  }
  return false;
}

export function rejectNoSqlInjection(req, res, next) {
  if (hasUnsafeKeys(req.body) || hasUnsafeKeys(req.query) || hasUnsafeKeys(req.params)) {
    return res.status(400).json({ message: 'Invalid input keys detected.' });
  }
  return next();
}

export async function verifyToken(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required. Please log in.' });
    }
    const token = header.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Authentication token is missing.' });
    }

    const decoded = verifyJwtString(token);
    const user = await store.findUserById(decoded.sub);
    if (!user) {
      return res.status(401).json({ message: 'Account no longer exists.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ message: 'Account has been deactivated by an administrator.' });
    }

    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session token.' });
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
}

/**
 * Resource ownership guard for single-booking routes.
 * Admins can access all bookings; Customers only their own; Providers only assigned bookings.
 */
export async function requireBookingAccess(req, res, next) {
  try {
    const booking = await store.findBookingById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const userId = String(req.user._id);
    const isAdmin = req.user.role === ROLES.ADMIN;
    const isCustomerOwner = req.user.role === ROLES.CUSTOMER && booking.customerId === userId;
    const isProviderOwner = req.user.role === ROLES.PROVIDER && booking.providerId === userId;

    if (!isAdmin && !isCustomerOwner && !isProviderOwner) {
      return res.status(403).json({
        message: 'Forbidden: you do not have access to this booking.',
      });
    }

    req.booking = booking;
    return next();
  } catch (err) {
    return next(err);
  }
}
