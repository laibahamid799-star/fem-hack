import express from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import store from '../data/store.js';
import { signToken, verifyToken } from '../middleware/auth.js';
import { KARACHI_AREAS, ROLES, VERIFICATION_STATUSES } from '../config/constants.js';
import { isMailerConfigured, sendVerificationEmail } from '../config/mailer.js';
import { avatarUploadMiddleware, uploadBufferToStorage } from '../config/cloudinary.js';

const router = express.Router();

function parseOptionalAvatar(req, res, next) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('multipart/form-data')) return next();
  avatarUploadMiddleware.single('avatar')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Invalid profile photo upload.' });
    }
    return next();
  });
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isEnvAdminInviteConfigured() {
  return Boolean(process.env.ADMIN_INVITE_CODE && process.env.ADMIN_INVITE_CODE.trim().length > 0);
}

/**
 * Returns whether an Admin invite code is configured via env or claimed in preview bootstrap.
 */
router.get('/admin-invite-status', async (_req, res, next) => {
  try {
    const envConfigured = isEnvAdminInviteConfigured();
    const claimed = store.hasClaimedAdminInvite();
    const adminCount = await store.countAdmins();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      configured: envConfigured || claimed,
      source: envConfigured ? 'env' : claimed ? 'claimed' : 'unclaimed',
      adminExists: adminCount >= 1,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * One-time bootstrap route when ADMIN_INVITE_CODE is unset in preview environments.
 * Locks itself immediately once claimed, when an admin exists, or whenever ADMIN_INVITE_CODE is set in env.
 */
router.post('/bootstrap-admin-invite', async (req, res, next) => {
  try {
    if ((await store.countAdmins()) >= 1) {
      return res.status(403).json({
        message: 'An administrator account already exists. Only one admin is allowed on Sahulat.',
      });
    }
    if (isEnvAdminInviteConfigured() || store.hasClaimedAdminInvite()) {
      return res.status(409).json({
        message: 'Admin invite code is already configured on the server.',
      });
    }
    const code = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim() : '';
    if (code.length < 6 || code.length > 64) {
      return res.status(400).json({
        message: 'Invite code must be between 6 and 64 characters.',
      });
    }
    const ok = await store.setClaimedAdminInvite(code);
    if (!ok) {
      return res.status(409).json({ message: 'Invite code was already claimed.' });
    }
    return res.status(201).json({
      message: 'Admin invite code has been set on the server. You can now use it for Admin sign-ups.',
      configured: true,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/register', parseOptionalAvatar, async (req, res, next) => {
  try {
    const { name, email, password, role = ROLES.CUSTOMER, phone = '', area = 'Gulshan-e-Iqbal', address = '', adminInviteCode = '' } = req.body || {};

    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      return res.status(400).json({ message: 'Please enter a valid full name (2–80 characters).' });
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
      return res.status(400).json({ message: 'Password must be at least 8 characters long.' });
    }
    if (!Object.values(ROLES).includes(role)) {
      return res.status(400).json({ message: 'Invalid role selected.' });
    }

    // Strict single-admin rule + server-side ADMIN_INVITE_CODE verification
    if (role === ROLES.ADMIN) {
      const existingAdmins = await store.countAdmins();
      if (existingAdmins >= 1) {
        return res.status(403).json({
          message:
            'An administrator account already exists. Only one admin is allowed on Sahulat.',
        });
      }

      const provided = typeof adminInviteCode === 'string' ? adminInviteCode.trim() : '';
      if (!provided) {
        return res.status(403).json({
          message: 'An Admin Invite Code is required to register as an administrator.',
        });
      }

      if (isEnvAdminInviteConfigured()) {
        if (!safeCompare(provided, process.env.ADMIN_INVITE_CODE.trim())) {
          return res.status(403).json({ message: 'Invalid Admin Invite Code.' });
        }
      } else if (store.hasClaimedAdminInvite()) {
        const matches = await store.verifyClaimedAdminInvite(provided);
        if (!matches) {
          return res.status(403).json({ message: 'Invalid Admin Invite Code.' });
        }
      } else {
        return res.status(403).json({
          message:
            'Admin invite code is not configured yet. Set ADMIN_INVITE_CODE in server secrets or claim one in the setup form.',
        });
      }
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const validArea = KARACHI_AREAS.includes(area) ? area : 'Gulshan-e-Iqbal';
    const otp = generateSixDigitOtp();
    const emailOtpHash = await bcrypt.hash(otp, 10);
    const emailOtpExpiresAt = new Date(Date.now() + 15 * 60 * 1000);

    let avatarUrl = '';
    let avatarPublicId = '';
    if (req.file) {
      const uploaded = await uploadBufferToStorage(req.file, 'sahulat/avatars');
      avatarUrl = uploaded.url;
      avatarPublicId = uploaded.publicId;
    }

    const userPayload = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role,
      phone: typeof phone === 'string' ? phone.trim().slice(0, 25) : '',
      area: validArea,
      address: typeof address === 'string' ? address.trim().slice(0, 250) : '',
      avatarUrl,
      avatarPublicId,
      isEmailVerified: false,
      emailOtpHash,
      emailOtpExpiresAt,
    };

    if (role === ROLES.PROVIDER) {
      userPayload.providerProfile = {
        headline: '',
        bio: '',
        categories: [],
        serviceAreas: [validArea],
        experienceYears: 1,
        cnicNumber: '',
        verificationStatus: VERIFICATION_STATUSES.UNSUBMITTED,
        rejectionReason: '',
        verifiedAt: null,
        verifiedBy: null,
        documents: [],
        completedJobsCount: 0,
      };
    }

    const user = await store.createUser(userPayload);
    const token = signToken(user);

    // Send verification email via Nodemailer (gracefully skips when SMTP env vars are unset)
    const mailResult = await sendVerificationEmail({
      to: user.email,
      name: user.name,
      otp,
    });

    return res.status(201).json({
      message: mailResult.delivered
        ? 'Account created. We sent a 6-digit verification code to your email.'
        : 'Account created. Configure SMTP env vars to send real verification emails.',
      token,
      user,
      emailVerificationSent: mailResult.delivered,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const userWithHash = await store.findUserByEmail(email, true);
    if (!userWithHash || !userWithHash.passwordHash) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (!userWithHash.isActive) {
      return res.status(403).json({
        message: 'This account has been deactivated. Contact a Sahulat administrator.',
      });
    }

    const valid = await bcrypt.compare(password, userWithHash.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const safeUser = { ...userWithHash };
    delete safeUser.passwordHash;
    delete safeUser.__v;

    const token = signToken(safeUser);
    return res.json({
      message: 'Signed in successfully.',
      token,
      user: safeUser,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', verifyToken, async (req, res) => {
  res.json({ user: req.user, mailerConfigured: isMailerConfigured() });
});

/**
 * Update the authenticated user's own profile (name, phone, area, address, optional DP).
 * Role, email, and isActive cannot be changed via this endpoint.
 */
router.patch('/profile', verifyToken, parseOptionalAvatar, async (req, res, next) => {
  try {
    const { name, phone, area, address, removeAvatar } = req.body || {};
    const updates = {};

    if (typeof name === 'string') {
      const cleanName = name.trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        return res.status(400).json({ message: 'Full name must be between 2 and 80 characters.' });
      }
      updates.name = cleanName;
    }

    if (typeof phone === 'string') {
      updates.phone = phone.trim().slice(0, 25);
    }

    if (typeof area === 'string' && area.trim()) {
      if (!KARACHI_AREAS.includes(area.trim())) {
        return res.status(400).json({ message: 'Please select a valid Karachi area.' });
      }
      updates.area = area.trim();
    }

    if (typeof address === 'string') {
      updates.address = address.trim().slice(0, 250);
    }

    if (req.file) {
      const uploaded = await uploadBufferToStorage(req.file, 'sahulat/avatars');
      updates.avatarUrl = uploaded.url;
      updates.avatarPublicId = uploaded.publicId;
    } else if (removeAvatar === 'true' || removeAvatar === true) {
      updates.avatarUrl = '';
      updates.avatarPublicId = '';
    }

    const updated = await store.updateUserProfile(req.user._id, updates);
    if (!updated) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    return res.json({
      message: 'Profile updated successfully.',
      user: updated,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/verify-email', verifyToken, async (req, res, next) => {
  try {
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: 'Please enter the 6-digit verification code.' });
    }
    const result = await store.verifyEmailOtp(req.user._id, otp);
    if (!result.ok) {
      return res.status(400).json({ message: result.reason });
    }
    return res.json({
      message: 'Email verified successfully.',
      user: result.user,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/resend-verification', verifyToken, async (req, res, next) => {
  try {
    if (req.user.isEmailVerified) {
      return res.json({ message: 'Your email is already verified.', delivered: false });
    }
    const otp = generateSixDigitOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await store.setEmailOtp(req.user._id, otpHash, expiresAt);

    const mailResult = await sendVerificationEmail({
      to: req.user.email,
      name: req.user.name,
      otp,
    });

    return res.json({
      message: mailResult.delivered
        ? 'A new 6-digit verification code has been emailed to you.'
        : 'SMTP is not configured on the server yet. Add SMTP_HOST, SMTP_USER, and SMTP_PASS to enable email delivery.',
      delivered: mailResult.delivered,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
