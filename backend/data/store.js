import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { isMongoConnected } from '../config/db.js';
import User from '../models/User.js';
import Service from '../models/Service.js';
import Booking from '../models/Booking.js';
import Notification from '../models/Notification.js';
import Transaction from '../models/Transaction.js';
import Review from '../models/Review.js';
import { getNextBookingTrackingNumber } from '../models/Counter.js';
import { KARACHI_AREAS, ROLES, VERIFICATION_STATUSES } from '../config/constants.js';

function genTxnCode() {
  return `TXN-2026-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function genId() {
  return crypto.randomBytes(12).toString('hex');
}

const DEFAULT_SERVICES = [
  {
    title: 'Inverter AC Servicing & Gas Check',
    slug: 'inverter-ac-servicing-gas-check',
    category: 'Home Services',
    description:
      'Complete indoor and outdoor unit master wash, drain line flush, cooling performance inspection, and gas pressure check by verified technicians.',
    estimatedDuration: '1–2 hours',
    price: 2500,
    areasCovered: [...KARACHI_AREAS],
    iconKey: 'wind',
    isActive: true,
  },
  {
    title: 'Home Nursing & Vitals Checkup',
    slug: 'home-nursing-vitals-checkup',
    category: 'Health Appointments',
    description:
      'Qualified nurse visit at home for blood pressure, sugar & oxygen monitoring, post-op dressing, IV drip administration, and elder care assistance.',
    estimatedDuration: '1 hour',
    price: 2000,
    areasCovered: [
      'Gulshan-e-Iqbal',
      'Clifton',
      'DHA',
      'PECHS',
      'Bahadurabad',
      'North Nazimabad',
    ],
    iconKey: 'heart-pulse',
    isActive: true,
  },
  {
    title: 'O/A-Level & Matric Home Tutoring',
    slug: 'o-a-level-matric-home-tutoring',
    category: 'Tutoring',
    description:
      'One-on-one home tutoring sessions for Mathematics, Physics, Chemistry, English, and Computer Science with verified subject specialists.',
    estimatedDuration: '1.5 hours',
    price: 1800,
    areasCovered: [
      'Gulshan-e-Iqbal',
      'Clifton',
      'DHA',
      'PECHS',
      'North Nazimabad',
      'Johar Town',
    ],
    iconKey: 'graduation-cap',
    isActive: true,
  },
  {
    title: 'Electrical Wiring & Plumbing Repair',
    slug: 'electrical-wiring-plumbing-repair',
    category: 'Repairs',
    description:
      'Fast diagnostic and repair for circuit breakers, UPS wiring, ceiling fans, leaking pipes, mixer taps, and water motor installation.',
    estimatedDuration: '1–2 hours',
    price: 1500,
    areasCovered: [...KARACHI_AREAS],
    iconKey: 'wrench',
    isActive: true,
  },
];

let defaultServicesInitializedMem = false;
let defaultServicesInitializedMongo = false;

// Clean runtime store used when MONGODB_URI is not configured (zero dummy users or bookings)
const mem = {
  users: [],
  services: [],
  bookings: [],
  notifications: [],
  transactions: [],
  reviews: [],
  bookingSeq: 0,
  claimedAdminInviteHash: null,
};

function sanitizeUser(user) {
  if (!user) return null;
  const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  const id = String(obj._id || obj.id);
  delete obj.passwordHash;
  delete obj.emailOtpHash;
  delete obj.emailOtpExpiresAt;
  delete obj.__v;
  return {
    ...obj,
    avatarUrl: obj.avatarUrl || '',
    walletBalance:
      typeof obj.walletBalance === 'number'
        ? obj.walletBalance
        : obj.role === ROLES.CUSTOMER
        ? 5000
        : 0,
    _id: id,
    id,
  };
}

function normalizeTxn(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const id = String(obj._id || obj.id);
  delete obj.__v;
  return {
    ...obj,
    _id: id,
    id,
    userId: String(obj.userId),
    bookingId: obj.bookingId ? String(obj.bookingId) : null,
  };
}

function hydrateBookingMem(b) {
  const customer = mem.users.find((u) => u._id === b.customerId);
  const provider = mem.users.find((u) => u._id === b.providerId);
  const service = mem.services.find((s) => s._id === b.serviceId);
  return {
    ...b,
    id: b._id,
    customer: customer
      ? {
          _id: customer._id,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          area: customer.area,
          avatarUrl: customer.avatarUrl || '',
        }
      : null,
    provider: provider
      ? {
          _id: provider._id,
          name: provider.name,
          email: provider.email,
          phone: provider.phone,
          area: provider.area,
          avatarUrl: provider.avatarUrl || '',
          headline: provider.providerProfile?.headline || '',
          verificationStatus: provider.providerProfile?.verificationStatus || 'unsubmitted',
        }
      : null,
    service: service
      ? { _id: service._id, title: service.title, category: service.category, estimatedDuration: service.estimatedDuration }
      : null,
    statusHistory: b.statusHistory.map((h) => ({ ...h })),
  };
}

function normalizeMongoBooking(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const customerObj = obj.customerId && typeof obj.customerId === 'object' ? obj.customerId : null;
  const providerObj = obj.providerId && typeof obj.providerId === 'object' ? obj.providerId : null;
  const serviceObj = obj.serviceId && typeof obj.serviceId === 'object' ? obj.serviceId : null;

  return {
    ...obj,
    _id: String(obj._id),
    id: String(obj._id),
    customerId: customerObj ? String(customerObj._id) : String(obj.customerId),
    providerId: providerObj ? String(providerObj._id) : String(obj.providerId),
    serviceId: serviceObj ? String(serviceObj._id) : String(obj.serviceId),
    customer: customerObj
      ? {
          _id: String(customerObj._id),
          name: customerObj.name,
          email: customerObj.email,
          phone: customerObj.phone || '',
          area: customerObj.area || '',
          avatarUrl: customerObj.avatarUrl || '',
        }
      : null,
    provider: providerObj
      ? {
          _id: String(providerObj._id),
          name: providerObj.name,
          email: providerObj.email,
          phone: providerObj.phone || '',
          area: providerObj.area || '',
          avatarUrl: providerObj.avatarUrl || '',
          headline: providerObj.providerProfile?.headline || '',
          verificationStatus: providerObj.providerProfile?.verificationStatus || 'unsubmitted',
        }
      : null,
    service: serviceObj
      ? {
          _id: String(serviceObj._id),
          title: serviceObj.title,
          category: serviceObj.category,
          estimatedDuration: serviceObj.estimatedDuration,
        }
      : null,
  };
}

export async function ensureDefaultServices() {
  if (isMongoConnected()) {
    if (defaultServicesInitializedMongo) return;
    defaultServicesInitializedMongo = true;
    const count = await Service.countDocuments();
    if (count === 0) {
      await Service.insertMany(DEFAULT_SERVICES, { ordered: false }).catch(() => {});
    }
    return;
  }

  if (defaultServicesInitializedMem) return;
  defaultServicesInitializedMem = true;
  if (mem.services.length === 0) {
    const now = new Date().toISOString();
    mem.services = DEFAULT_SERVICES.map((svc) => ({
      _id: genId(),
      ...svc,
      createdAt: now,
    }));
  }
}

export async function ensureMemorySeeded() {
  await ensureDefaultServices();
}

export const store = {
  hasClaimedAdminInvite() {
    return Boolean(mem.claimedAdminInviteHash);
  },
  async setClaimedAdminInvite(code) {
    if (mem.claimedAdminInviteHash) return false;
    mem.claimedAdminInviteHash = await bcrypt.hash(code, 10);
    return true;
  },
  async verifyClaimedAdminInvite(code) {
    if (!mem.claimedAdminInviteHash) return false;
    return bcrypt.compare(code, mem.claimedAdminInviteHash);
  },

  // USERS
  async findUserByEmail(email, includePassword = false) {
    const cleanEmail = String(email).toLowerCase().trim();
    if (isMongoConnected()) {
      const q = User.findOne({ email: cleanEmail });
      if (includePassword) q.select('+passwordHash');
      const doc = await q.exec();
      if (!doc) return null;
      return includePassword ? { ...doc.toObject(), _id: String(doc._id), id: String(doc._id) } : sanitizeUser(doc);
    }
    const user = mem.users.find((u) => u.email === cleanEmail);
    if (!user) return null;
    return includePassword ? { ...user, id: user._id } : sanitizeUser(user);
  },

  async findUserById(id) {
    if (!id) return null;
    if (isMongoConnected()) {
      const doc = await User.findById(id).exec().catch(() => null);
      return sanitizeUser(doc);
    }
    const user = mem.users.find((u) => u._id === String(id));
    return sanitizeUser(user);
  },

  async createUser(data) {
    if (isMongoConnected()) {
      const created = await User.create(data);
      return sanitizeUser(created);
    }
    const user = {
      _id: genId(),
      name: data.name,
      email: String(data.email).toLowerCase().trim(),
      passwordHash: data.passwordHash,
      role: data.role,
      phone: data.phone || '',
      area: data.area || 'Gulshan-e-Iqbal',
      address: data.address || '',
      avatarUrl: data.avatarUrl || '',
      avatarPublicId: data.avatarPublicId || '',
      walletBalance:
        typeof data.walletBalance === 'number'
          ? data.walletBalance
          : data.role === ROLES.CUSTOMER
          ? 5000
          : 0,
      isActive: true,
      isEmailVerified: Boolean(data.isEmailVerified),
      emailOtpHash: data.emailOtpHash || null,
      emailOtpExpiresAt: data.emailOtpExpiresAt || null,
      providerProfile: data.providerProfile,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mem.users.push(user);
    return sanitizeUser(user);
  },

  async countAdmins() {
    if (isMongoConnected()) {
      return User.countDocuments({ role: { $in: [ROLES.ADMIN, 'admin', 'ADMIN'] } });
    }
    return mem.users.filter((u) => String(u.role || '').toLowerCase() === 'admin').length;
  },

  async updateUserProfile(userId, updates) {
    const allowed = {};
    if (typeof updates.name === 'string') allowed.name = updates.name;
    if (typeof updates.phone === 'string') allowed.phone = updates.phone;
    if (typeof updates.area === 'string') allowed.area = updates.area;
    if (typeof updates.address === 'string') allowed.address = updates.address;
    if (typeof updates.avatarUrl === 'string') allowed.avatarUrl = updates.avatarUrl;
    if (typeof updates.avatarPublicId === 'string') allowed.avatarPublicId = updates.avatarPublicId;

    if (isMongoConnected()) {
      const updated = await User.findByIdAndUpdate(
        userId,
        { $set: allowed },
        { new: true, runValidators: true }
      ).exec();
      return sanitizeUser(updated);
    }

    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return null;
    Object.assign(user, allowed, { updatedAt: new Date().toISOString() });
    return sanitizeUser(user);
  },

  async setEmailOtp(userId, otpHash, expiresAt) {
    if (isMongoConnected()) {
      await User.findByIdAndUpdate(userId, {
        $set: { emailOtpHash: otpHash, emailOtpExpiresAt: expiresAt },
      });
      return true;
    }
    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return false;
    user.emailOtpHash = otpHash;
    user.emailOtpExpiresAt = expiresAt;
    return true;
  },

  async verifyEmailOtp(userId, plainOtp) {
    if (isMongoConnected()) {
      const user = await User.findById(userId).select('+emailOtpHash +emailOtpExpiresAt');
      if (!user) return { ok: false, reason: 'Account not found.' };
      if (user.isEmailVerified) return { ok: true, user: sanitizeUser(user) };
      if (!user.emailOtpHash || !user.emailOtpExpiresAt) {
        return { ok: false, reason: 'No active verification code. Request a new one.' };
      }
      if (new Date(user.emailOtpExpiresAt).getTime() < Date.now()) {
        return { ok: false, reason: 'Verification code has expired. Request a new one.' };
      }
      const match = await bcrypt.compare(String(plainOtp), user.emailOtpHash);
      if (!match) return { ok: false, reason: 'Invalid verification code.' };
      user.isEmailVerified = true;
      user.emailOtpHash = null;
      user.emailOtpExpiresAt = null;
      await user.save();
      return { ok: true, user: sanitizeUser(user) };
    }
    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return { ok: false, reason: 'Account not found.' };
    if (user.isEmailVerified) return { ok: true, user: sanitizeUser(user) };
    if (!user.emailOtpHash || !user.emailOtpExpiresAt) {
      return { ok: false, reason: 'No active verification code. Request a new one.' };
    }
    if (new Date(user.emailOtpExpiresAt).getTime() < Date.now()) {
      return { ok: false, reason: 'Verification code has expired. Request a new one.' };
    }
    const match = await bcrypt.compare(String(plainOtp), user.emailOtpHash);
    if (!match) return { ok: false, reason: 'Invalid verification code.' };
    user.isEmailVerified = true;
    user.emailOtpHash = null;
    user.emailOtpExpiresAt = null;
    user.updatedAt = new Date().toISOString();
    return { ok: true, user: sanitizeUser(user) };
  },

  async listUsers({ role, search } = {}) {
    if (isMongoConnected()) {
      const filter = {};
      if (role && Object.values(ROLES).includes(role)) filter.role = role;
      if (search && typeof search === 'string') {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { name: { $regex: escaped, $options: 'i' } },
          { email: { $regex: escaped, $options: 'i' } },
          { area: { $regex: escaped, $options: 'i' } },
        ];
      }
      const docs = await User.find(filter).sort({ createdAt: -1 }).exec();
      return docs.map(sanitizeUser);
    }
    let list = mem.users.map(sanitizeUser);
    if (role && Object.values(ROLES).includes(role)) {
      list = list.filter((u) => u.role === role);
    }
    if (search && typeof search === 'string' && search.trim()) {
      const s = search.trim().toLowerCase();
      list = list.filter(
        (u) =>
          u.name.toLowerCase().includes(s) ||
          u.email.toLowerCase().includes(s) ||
          (u.area || '').toLowerCase().includes(s)
      );
    }
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async listAdmins() {
    return this.listUsers({ role: ROLES.ADMIN });
  },

  async listProviders({ verificationStatus, category, area, verifiedOnly = false } = {}) {
    if (isMongoConnected()) {
      const filter = { role: ROLES.PROVIDER, isActive: true };
      if (verifiedOnly) {
        filter['providerProfile.verificationStatus'] = VERIFICATION_STATUSES.VERIFIED;
      } else if (verificationStatus) {
        filter['providerProfile.verificationStatus'] = verificationStatus;
      }
      if (category) filter['providerProfile.categories'] = category;
      if (area) filter['providerProfile.serviceAreas'] = area;
      const docs = await User.find(filter).sort({ createdAt: -1 }).exec();
      return docs.map(sanitizeUser);
    }
    let list = mem.users.filter((u) => u.role === ROLES.PROVIDER && u.isActive);
    if (verifiedOnly) {
      list = list.filter((u) => u.providerProfile?.verificationStatus === VERIFICATION_STATUSES.VERIFIED);
    } else if (verificationStatus && verificationStatus !== 'all') {
      list = list.filter((u) => u.providerProfile?.verificationStatus === verificationStatus);
    }
    if (category && category !== 'all') {
      list = list.filter((u) => u.providerProfile?.categories?.includes(category));
    }
    if (area && area !== 'all') {
      list = list.filter((u) => u.providerProfile?.serviceAreas?.includes(area));
    }
    return list.map(sanitizeUser);
  },

  async updateProviderApplication(userId, profileUpdates, newDocs = []) {
    if (isMongoConnected()) {
      const user = await User.findById(userId);
      if (!user) return null;
      const existing = user.providerProfile ? user.providerProfile.toObject() : { documents: [] };
      user.providerProfile = {
        ...existing,
        ...profileUpdates,
        documents: [...(existing.documents || []), ...newDocs],
        verificationStatus: VERIFICATION_STATUSES.PENDING,
        rejectionReason: '',
      };
      await user.save();
      return sanitizeUser(user);
    }
    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return null;
    const existing = user.providerProfile || { documents: [], completedJobsCount: 0 };
    const docsWithIds = newDocs.map((d) => ({
      ...d,
      _id: genId(),
      uploadedAt: new Date().toISOString(),
    }));
    user.providerProfile = {
      ...existing,
      ...profileUpdates,
      documents: [...(existing.documents || []), ...docsWithIds],
      verificationStatus: VERIFICATION_STATUSES.PENDING,
      rejectionReason: '',
    };
    user.updatedAt = new Date().toISOString();
    return sanitizeUser(user);
  },

  async reviewProvider(providerId, { decision, reason, adminId }) {
    const status =
      decision === 'verify'
        ? VERIFICATION_STATUSES.VERIFIED
        : VERIFICATION_STATUSES.REJECTED;
    if (isMongoConnected()) {
      const user = await User.findOne({ _id: providerId, role: ROLES.PROVIDER });
      if (!user) return null;
      user.providerProfile = {
        ...(user.providerProfile ? user.providerProfile.toObject() : {}),
        verificationStatus: status,
        rejectionReason: status === VERIFICATION_STATUSES.REJECTED ? reason || 'Documents could not be verified.' : '',
        verifiedAt: status === VERIFICATION_STATUSES.VERIFIED ? new Date() : null,
        verifiedBy: status === VERIFICATION_STATUSES.VERIFIED ? adminId : null,
      };
      await user.save();
      return sanitizeUser(user);
    }
    const user = mem.users.find((u) => u._id === String(providerId) && u.role === ROLES.PROVIDER);
    if (!user) return null;
    user.providerProfile = {
      ...(user.providerProfile || {}),
      verificationStatus: status,
      rejectionReason: status === VERIFICATION_STATUSES.REJECTED ? reason || 'Documents could not be verified.' : '',
      verifiedAt: status === VERIFICATION_STATUSES.VERIFIED ? new Date().toISOString() : null,
      verifiedBy: status === VERIFICATION_STATUSES.VERIFIED ? adminId : null,
    };
    user.updatedAt = new Date().toISOString();
    return sanitizeUser(user);
  },

  async toggleUserActive(userId) {
    if (isMongoConnected()) {
      const user = await User.findById(userId);
      if (!user) return null;
      if (user.role === ROLES.ADMIN) {
        const err = new Error('Administrator account cannot be deactivated.');
        err.status = 403;
        throw err;
      }
      user.isActive = !user.isActive;
      await user.save();
      return sanitizeUser(user);
    }
    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return null;
    if (user.role === ROLES.ADMIN) {
      const err = new Error('Administrator account cannot be deactivated.');
      err.status = 403;
      throw err;
    }
    user.isActive = !user.isActive;
    user.updatedAt = new Date().toISOString();
    return sanitizeUser(user);
  },

  // SERVICES
  async listServices({ category, area, search } = {}) {
    if (isMongoConnected()) {
      const filter = { isActive: true };
      if (category && category !== 'all') filter.category = category;
      if (area && area !== 'all') filter.areasCovered = area;
      if (search && typeof search === 'string') {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { title: { $regex: escaped, $options: 'i' } },
          { description: { $regex: escaped, $options: 'i' } },
          { category: { $regex: escaped, $options: 'i' } },
        ];
      }
      const docs = await Service.find(filter).sort({ createdAt: -1 }).exec();
      return docs.map((d) => ({ ...d.toObject(), _id: String(d._id), id: String(d._id) }));
    }
    let list = mem.services.filter((s) => s.isActive);
    if (category && category !== 'all') list = list.filter((s) => s.category === category);
    if (area && area !== 'all') list = list.filter((s) => s.areasCovered.includes(area));
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
      );
    }
    return list.map((s) => ({ ...s, id: s._id }));
  },

  async createService(data) {
    const baseSlug = String(data.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${baseSlug || 'service'}-${crypto.randomBytes(3).toString('hex')}`;

    if (isMongoConnected()) {
      const created = await Service.create({
        title: data.title,
        slug,
        category: data.category,
        description: data.description,
        estimatedDuration: data.estimatedDuration || '1–2 hours',
        price: typeof data.price === 'number' && data.price >= 0 ? Math.round(data.price) : 1500,
        areasCovered: data.areasCovered || [],
        iconKey: data.iconKey || 'wrench',
        isActive: true,
      });
      return { ...created.toObject(), _id: String(created._id), id: String(created._id) };
    }

    const svc = {
      _id: genId(),
      title: data.title,
      slug,
      category: data.category,
      description: data.description,
      estimatedDuration: data.estimatedDuration || '1–2 hours',
      price: typeof data.price === 'number' && data.price >= 0 ? Math.round(data.price) : 1500,
      areasCovered: data.areasCovered || [],
      iconKey: data.iconKey || 'wrench',
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    mem.services.unshift(svc);
    return { ...svc, id: svc._id };
  },

  async deleteService(id) {
    if (isMongoConnected()) {
      const removed = await Service.findByIdAndDelete(id).exec().catch(() => null);
      return Boolean(removed);
    }
    const idx = mem.services.findIndex((s) => s._id === String(id));
    if (idx === -1) return false;
    mem.services.splice(idx, 1);
    return true;
  },

  async findServiceById(id) {
    if (!id) return null;
    if (isMongoConnected()) {
      const doc = await Service.findById(id).exec().catch(() => null);
      return doc ? { ...doc.toObject(), _id: String(doc._id), id: String(doc._id) } : null;
    }
    const svc = mem.services.find((s) => s._id === String(id));
    return svc ? { ...svc, id: svc._id } : null;
  },

  // BOOKINGS
  async createBooking(data, actor) {
    const initialHistory = {
      status: 'Requested',
      updatedBy: actor._id,
      updatedByName: actor.name,
      role: actor.role,
      timestamp: new Date().toISOString(),
      note: data.initialNote || 'Booking submitted via Sahulat platform.',
    };

    if (isMongoConnected()) {
      const trackingNumber = await getNextBookingTrackingNumber();
      const created = await Booking.create({
        trackingNumber,
        customerId: data.customerId,
        providerId: data.providerId,
        serviceId: data.serviceId,
        serviceTitle: data.serviceTitle,
        category: data.category,
        area: data.area,
        address: data.address,
        scheduledDate: data.scheduledDate,
        scheduledTime: data.scheduledTime,
        notes: data.notes || '',
        status: 'Requested',
        statusHistory: [initialHistory],
        amount: typeof data.amount === 'number' && data.amount >= 0 ? Math.round(data.amount) : 1500,
        paymentStatus: 'Unpaid',
        paidAt: null,
      });
      const populated = await Booking.findById(created._id)
        .populate('customerId', 'name email phone area avatarUrl')
        .populate('providerId', 'name email phone area avatarUrl providerProfile.headline providerProfile.verificationStatus')
        .populate('serviceId', 'title category estimatedDuration');
      return normalizeMongoBooking(populated);
    }

    mem.bookingSeq += 1;
    const trackingNumber = `SH-2026-${String(mem.bookingSeq).padStart(4, '0')}`;
    const booking = {
      _id: genId(),
      trackingNumber,
      customerId: String(data.customerId),
      providerId: String(data.providerId),
      serviceId: String(data.serviceId),
      serviceTitle: data.serviceTitle,
      category: data.category,
      area: data.area,
      address: data.address,
      scheduledDate: data.scheduledDate,
      scheduledTime: data.scheduledTime,
      notes: data.notes || '',
      status: 'Requested',
      statusHistory: [Object.freeze({ _id: genId(), ...initialHistory })],
      amount: typeof data.amount === 'number' && data.amount >= 0 ? Math.round(data.amount) : 1500,
      paymentStatus: 'Unpaid',
      paidAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mem.bookings.unshift(booking);
    return hydrateBookingMem(booking);
  },

  async findBookingById(id) {
    if (!id) return null;
    if (isMongoConnected()) {
      const doc = await Booking.findById(id)
        .populate('customerId', 'name email phone area avatarUrl')
        .populate('providerId', 'name email phone area avatarUrl providerProfile.headline providerProfile.verificationStatus')
        .populate('serviceId', 'title category estimatedDuration')
        .exec()
        .catch(() => null);
      return doc ? normalizeMongoBooking(doc) : null;
    }
    const b = mem.bookings.find((item) => item._id === String(id));
    return b ? hydrateBookingMem(b) : null;
  },

  async findBookingByTracking(trackingNumber) {
    const clean = String(trackingNumber || '').trim().toUpperCase();
    if (!clean) return null;
    if (isMongoConnected()) {
      const doc = await Booking.findOne({ trackingNumber: clean })
        .populate('customerId', 'name area')
        .populate('providerId', 'name area providerProfile.headline providerProfile.verificationStatus')
        .populate('serviceId', 'title category estimatedDuration')
        .exec();
      return doc ? normalizeMongoBooking(doc) : null;
    }
    const b = mem.bookings.find((item) => item.trackingNumber.toUpperCase() === clean);
    return b ? hydrateBookingMem(b) : null;
  },

  async listBookings({ customerId, providerId, status, category, area, search } = {}) {
    if (isMongoConnected()) {
      const filter = {};
      if (customerId) filter.customerId = customerId;
      if (providerId) filter.providerId = providerId;
      if (status && status !== 'all') filter.status = status;
      if (category && category !== 'all') filter.category = category;
      if (area && area !== 'all') filter.area = area;
      if (search && typeof search === 'string' && search.trim()) {
        const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { trackingNumber: { $regex: escaped, $options: 'i' } },
          { serviceTitle: { $regex: escaped, $options: 'i' } },
          { area: { $regex: escaped, $options: 'i' } },
          { address: { $regex: escaped, $options: 'i' } },
        ];
      }
      const docs = await Booking.find(filter)
        .populate('customerId', 'name email phone area avatarUrl')
        .populate('providerId', 'name email phone area avatarUrl providerProfile.headline providerProfile.verificationStatus')
        .populate('serviceId', 'title category estimatedDuration')
        .sort({ createdAt: -1 })
        .exec();
      return docs.map(normalizeMongoBooking);
    }

    let list = mem.bookings.map(hydrateBookingMem);
    if (customerId) list = list.filter((b) => b.customerId === String(customerId));
    if (providerId) list = list.filter((b) => b.providerId === String(providerId));
    if (status && status !== 'all') list = list.filter((b) => b.status === status);
    if (category && category !== 'all') list = list.filter((b) => b.category === category);
    if (area && area !== 'all') list = list.filter((b) => b.area === area);
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (b) =>
          b.trackingNumber.toLowerCase().includes(q) ||
          b.serviceTitle.toLowerCase().includes(q) ||
          b.area.toLowerCase().includes(q) ||
          b.address.toLowerCase().includes(q) ||
          (b.customer?.name || '').toLowerCase().includes(q) ||
          (b.provider?.name || '').toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async appendBookingStatus(bookingId, { status, note, actor }) {
    const historyEntry = {
      status,
      updatedBy: actor._id,
      updatedByName: actor.name,
      role: actor.role,
      timestamp: new Date().toISOString(),
      note: note || `Status updated to ${status}.`,
    };

    if (isMongoConnected()) {
      const updated = await Booking.findByIdAndUpdate(
        bookingId,
        {
          $set: { status },
          $push: { statusHistory: historyEntry },
        },
        { new: true, runValidators: true }
      )
        .populate('customerId', 'name email phone area avatarUrl')
        .populate('providerId', 'name email phone area avatarUrl providerProfile.headline providerProfile.verificationStatus')
        .populate('serviceId', 'title category estimatedDuration');

      if (updated && status === 'Completed') {
        await User.findByIdAndUpdate(updated.providerId._id || updated.providerId, {
          $inc: { 'providerProfile.completedJobsCount': 1 },
        });
      }
      return updated ? normalizeMongoBooking(updated) : null;
    }

    const b = mem.bookings.find((item) => item._id === String(bookingId));
    if (!b) return null;
    b.status = status;
    b.updatedAt = new Date().toISOString();
    b.statusHistory.push(Object.freeze({ _id: genId(), ...historyEntry }));

    if (status === 'Completed') {
      const provider = mem.users.find((u) => u._id === b.providerId);
      if (provider?.providerProfile) {
        provider.providerProfile.completedJobsCount =
          (provider.providerProfile.completedJobsCount || 0) + 1;
      }
    }
    return hydrateBookingMem(b);
  },

  // NOTIFICATIONS
  async createNotification(data) {
    if (isMongoConnected()) {
      const doc = await Notification.create(data);
      return { ...doc.toObject(), _id: String(doc._id), id: String(doc._id), recipientId: String(doc.recipientId) };
    }
    const item = {
      _id: genId(),
      recipientId: String(data.recipientId),
      type: data.type,
      title: data.title,
      message: data.message,
      bookingId: data.bookingId ? String(data.bookingId) : null,
      trackingNumber: data.trackingNumber || '',
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    mem.notifications.unshift(item);
    return { ...item, id: item._id };
  },

  async listNotifications(recipientId) {
    if (isMongoConnected()) {
      const docs = await Notification.find({ recipientId })
        .sort({ createdAt: -1 })
        .limit(50)
        .exec();
      const unreadCount = await Notification.countDocuments({ recipientId, isRead: false });
      return {
        notifications: docs.map((d) => ({
          ...d.toObject(),
          _id: String(d._id),
          id: String(d._id),
          recipientId: String(d.recipientId),
        })),
        unreadCount,
      };
    }
    const list = mem.notifications
      .filter((n) => n.recipientId === String(recipientId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 50)
      .map((n) => ({ ...n, id: n._id }));
    const unreadCount = list.filter((n) => !n.isRead).length;
    return { notifications: list, unreadCount };
  },

  async markNotificationRead(notificationId, recipientId) {
    if (isMongoConnected()) {
      const doc = await Notification.findOneAndUpdate(
        { _id: notificationId, recipientId },
        { $set: { isRead: true } },
        { new: true }
      );
      return doc ? { ...doc.toObject(), _id: String(doc._id), id: String(doc._id) } : null;
    }
    const item = mem.notifications.find(
      (n) => n._id === String(notificationId) && n.recipientId === String(recipientId)
    );
    if (!item) return null;
    item.isRead = true;
    return { ...item, id: item._id };
  },

  async markAllNotificationsRead(recipientId) {
    if (isMongoConnected()) {
      await Notification.updateMany({ recipientId, isRead: false }, { $set: { isRead: true } });
      return true;
    }
    for (const n of mem.notifications) {
      if (n.recipientId === String(recipientId)) n.isRead = true;
    }
    return true;
  },

  // SIMULATED SAHULAT WALLET, IDEMPOTENT PAYMENTS & RECEIPTS
  async getWalletSummary(userId) {
    if (isMongoConnected()) {
      const user = await User.findById(userId).exec().catch(() => null);
      if (!user) return null;
      const safe = sanitizeUser(user);
      const txns = await Transaction.find({ userId })
        .sort({ createdAt: -1 })
        .limit(100)
        .exec();
      return {
        walletBalance: safe.walletBalance,
        transactions: txns.map(normalizeTxn),
      };
    }

    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return null;
    const safe = sanitizeUser(user);
    const txns = mem.transactions
      .filter((t) => t.userId === String(userId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 100)
      .map(normalizeTxn);
    return {
      walletBalance: safe.walletBalance,
      transactions: txns,
    };
  },

  async topUpWallet(userId, amount, description = '') {
    const cleanAmount = Math.round(Number(amount));
    if (isMongoConnected()) {
      // Ensure legacy Customer documents without walletBalance get their 5000 PKR default before topping up
      await User.updateOne(
        { _id: userId, walletBalance: { $exists: false } },
        { $set: { walletBalance: 5000 } }
      ).exec();
      const updatedUser = await User.findByIdAndUpdate(
        userId,
        { $inc: { walletBalance: cleanAmount } },
        { new: true }
      ).exec();
      if (!updatedUser) return null;
      const safe = sanitizeUser(updatedUser);
      const txn = await Transaction.create({
        transactionCode: genTxnCode(),
        userId,
        bookingId: null,
        trackingNumber: '',
        type: 'Top-up',
        direction: 'Credit',
        amount: cleanAmount,
        balanceAfter: safe.walletBalance,
        paymentMethod: 'Sahulat Wallet',
        status: 'Completed',
        description: description || `Added PKR ${cleanAmount.toLocaleString()} to Sahulat Wallet`,
      });
      return {
        walletBalance: safe.walletBalance,
        user: safe,
        transaction: normalizeTxn(txn),
      };
    }

    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return null;
    const current = typeof user.walletBalance === 'number' ? user.walletBalance : 5000;
    user.walletBalance = current + cleanAmount;
    user.updatedAt = new Date().toISOString();
    const txn = {
      _id: genId(),
      transactionCode: genTxnCode(),
      userId: String(userId),
      bookingId: null,
      trackingNumber: '',
      type: 'Top-up',
      direction: 'Credit',
      amount: cleanAmount,
      balanceAfter: user.walletBalance,
      paymentMethod: 'Sahulat Wallet',
      status: 'Completed',
      description: description || `Added PKR ${cleanAmount.toLocaleString()} to Sahulat Wallet`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mem.transactions.unshift(txn);
    return {
      walletBalance: user.walletBalance,
      user: sanitizeUser(user),
      transaction: normalizeTxn(txn),
    };
  },

  async payBookingFromWallet({ userId, bookingId, idempotencyKey }) {
    if (isMongoConnected()) {
      // 1. Idempotency replay check first (prevents double-charge on network retry / double-tap)
      const existingByKey = await Transaction.findOne({ idempotencyKey }).exec();
      if (existingByKey) {
        if (String(existingByKey.userId) !== String(userId)) {
          return { error: 'Idempotency key conflict.', status: 409 };
        }
        const [replayBooking, replayUser] = await Promise.all([
          this.findBookingById(existingByKey.bookingId),
          this.findUserById(userId),
        ]);
        return {
          idempotentReplay: true,
          walletBalance: replayUser?.walletBalance ?? existingByKey.balanceAfter,
          booking: replayBooking,
          transaction: normalizeTxn(existingByKey),
        };
      }

      // 2. Load booking & verify ownership + status
      const booking = await this.findBookingById(bookingId);
      if (!booking) {
        return { error: 'Booking not found.', status: 404 };
      }
      if (String(booking.customerId) !== String(userId)) {
        return { error: 'Forbidden: you can only pay for your own bookings.', status: 403 };
      }
      if (booking.status === 'Cancelled') {
        return { error: 'Cancelled bookings cannot be paid.', status: 400 };
      }
      if (booking.paymentStatus === 'Paid') {
        const existingTxn = await Transaction.findOne({
          bookingId: booking._id,
          type: 'Booking Payment',
          status: 'Completed',
        }).exec();
        return {
          error: 'This booking has already been paid.',
          status: 409,
          alreadyPaid: true,
          booking,
          transaction: normalizeTxn(existingTxn),
        };
      }

      const amount = Math.round(Number(booking.amount ?? 1500));
      if (!Number.isFinite(amount) || amount <= 0) {
        return { error: 'Invalid booking payment amount.', status: 400 };
      }

      // 3. Ensure legacy Customer records have default 5000 PKR before atomic deduction
      await User.updateOne(
        { _id: userId, walletBalance: { $exists: false } },
        { $set: { walletBalance: 5000 } }
      ).exec();

      // Atomic balance deduction (only succeeds if walletBalance >= amount)
      const debitedUser = await User.findOneAndUpdate(
        { _id: userId, walletBalance: { $gte: amount } },
        { $inc: { walletBalance: -amount } },
        { new: true }
      ).exec();

      if (!debitedUser) {
        return {
          error: 'Insufficient wallet balance. Please add cash.',
          status: 400,
        };
      }

      const now = new Date();
      let updatedBookingDoc = null;

      try {
        // 4. Atomically flip booking Unpaid/unset -> Paid (never touches statusHistory)
        updatedBookingDoc = await Booking.findOneAndUpdate(
          { _id: bookingId, customerId: userId, paymentStatus: { $ne: 'Paid' } },
          { $set: { paymentStatus: 'Paid', amount, paidAt: now } },
          { new: true }
        )
          .populate('customerId', 'name email phone area avatarUrl')
          .populate('providerId', 'name email phone area avatarUrl providerProfile.headline providerProfile.verificationStatus')
          .populate('serviceId', 'title category estimatedDuration')
          .exec();

        if (!updatedBookingDoc) {
          // Concurrent request already marked booking Paid — refund immediately
          await User.findByIdAndUpdate(userId, { $inc: { walletBalance: amount } }).exec();
          const freshBooking = await this.findBookingById(bookingId);
          const existingTxn = await Transaction.findOne({
            bookingId,
            type: 'Booking Payment',
            status: 'Completed',
          }).exec();
          return {
            error: 'This booking has already been paid.',
            status: 409,
            alreadyPaid: true,
            booking: freshBooking,
            transaction: normalizeTxn(existingTxn),
          };
        }

        // 5. Record immutable Debit Transaction with unique idempotencyKey
        const createdTxn = await Transaction.create({
          transactionCode: genTxnCode(),
          userId,
          bookingId: updatedBookingDoc._id,
          trackingNumber: updatedBookingDoc.trackingNumber,
          type: 'Booking Payment',
          direction: 'Debit',
          amount,
          balanceAfter: debitedUser.walletBalance,
          paymentMethod: 'Sahulat Wallet',
          status: 'Completed',
          idempotencyKey,
          description: `Payment for ${updatedBookingDoc.serviceTitle} (${updatedBookingDoc.trackingNumber})`,
        });

        return {
          idempotentReplay: false,
          walletBalance: debitedUser.walletBalance,
          booking: normalizeMongoBooking(updatedBookingDoc),
          transaction: normalizeTxn(createdTxn),
        };
      } catch (err) {
        // Crash/duplicate-key safety rollback: restore booking & refund wallet
        if (updatedBookingDoc) {
          await Booking.findByIdAndUpdate(bookingId, {
            $set: { paymentStatus: 'Unpaid', paidAt: null },
          }).exec().catch(() => {});
        }
        await User.findByIdAndUpdate(userId, {
          $inc: { walletBalance: amount },
        }).exec().catch(() => {});

        if (err && err.code === 11000) {
          const replayTxn = await Transaction.findOne({ idempotencyKey }).exec();
          if (replayTxn && String(replayTxn.userId) === String(userId)) {
            const [replayBooking, replayUser] = await Promise.all([
              this.findBookingById(replayTxn.bookingId),
              this.findUserById(userId),
            ]);
            return {
              idempotentReplay: true,
              walletBalance: replayUser?.walletBalance ?? replayTxn.balanceAfter,
              booking: replayBooking,
              transaction: normalizeTxn(replayTxn),
            };
          }
        }
        throw err;
      }
    }

    // In-memory preview mode (same strict idempotency + rollback guarantees)
    const existingByKey = mem.transactions.find((t) => t.idempotencyKey === idempotencyKey);
    if (existingByKey) {
      if (existingByKey.userId !== String(userId)) {
        return { error: 'Idempotency key conflict.', status: 409 };
      }
      const userObj = mem.users.find((u) => u._id === String(userId));
      const bObj = mem.bookings.find((b) => b._id === existingByKey.bookingId);
      return {
        idempotentReplay: true,
        walletBalance: userObj?.walletBalance ?? existingByKey.balanceAfter,
        booking: bObj ? hydrateBookingMem(bObj) : null,
        transaction: normalizeTxn(existingByKey),
      };
    }

    const b = mem.bookings.find((item) => item._id === String(bookingId));
    if (!b) return { error: 'Booking not found.', status: 404 };
    if (b.customerId !== String(userId)) {
      return { error: 'Forbidden: you can only pay for your own bookings.', status: 403 };
    }
    if (b.status === 'Cancelled') {
      return { error: 'Cancelled bookings cannot be paid.', status: 400 };
    }
    if (b.paymentStatus === 'Paid') {
      const existingTxn = mem.transactions.find(
        (t) => t.bookingId === b._id && t.type === 'Booking Payment' && t.status === 'Completed'
      );
      return {
        error: 'This booking has already been paid.',
        status: 409,
        alreadyPaid: true,
        booking: hydrateBookingMem(b),
        transaction: normalizeTxn(existingTxn),
      };
    }

    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return { error: 'Account not found.', status: 404 };

    const amount = Math.round(Number(b.amount ?? 1500));
    const balance = typeof user.walletBalance === 'number' ? user.walletBalance : 5000;
    if (balance < amount) {
      return { error: 'Insufficient wallet balance. Please add cash.', status: 400 };
    }

    const prevBalance = balance;
    const nowIso = new Date().toISOString();
    try {
      user.walletBalance = prevBalance - amount;
      user.updatedAt = nowIso;
      b.paymentStatus = 'Paid';
      b.paidAt = nowIso;
      b.updatedAt = nowIso;

      const txn = {
        _id: genId(),
        transactionCode: genTxnCode(),
        userId: String(userId),
        bookingId: b._id,
        trackingNumber: b.trackingNumber,
        type: 'Booking Payment',
        direction: 'Debit',
        amount,
        balanceAfter: user.walletBalance,
        paymentMethod: 'Sahulat Wallet',
        status: 'Completed',
        idempotencyKey,
        description: `Payment for ${b.serviceTitle} (${b.trackingNumber})`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      mem.transactions.unshift(txn);

      return {
        idempotentReplay: false,
        walletBalance: user.walletBalance,
        booking: hydrateBookingMem(b),
        transaction: normalizeTxn(txn),
      };
    } catch (err) {
      user.walletBalance = prevBalance;
      b.paymentStatus = 'Unpaid';
      b.paidAt = null;
      throw err;
    }
  },

  async getBookingReceipt(bookingId) {
    const booking = await this.findBookingById(bookingId);
    if (!booking) return null;

    if (isMongoConnected()) {
      const txn = await Transaction.findOne({
        bookingId: booking._id,
        type: 'Booking Payment',
        status: 'Completed',
      })
        .sort({ createdAt: -1 })
        .exec();
      return { booking, transaction: normalizeTxn(txn) };
    }

    const txn = mem.transactions.find(
      (t) =>
        t.bookingId === String(booking._id) &&
        t.type === 'Booking Payment' &&
        t.status === 'Completed'
    );
    return { booking, transaction: normalizeTxn(txn) };
  },

  async getSimulatedRevenueSummary() {
    if (isMongoConnected()) {
      const paidAgg = await Transaction.aggregate([
        { $match: { type: 'Booking Payment', status: 'Completed' } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]);
      const unpaidCount = await Booking.countDocuments({
        paymentStatus: { $ne: 'Paid' },
        status: { $ne: 'Cancelled' },
      });
      return {
        totalSimulatedRevenue: paidAgg[0]?.total || 0,
        paidBookingsCount: paidAgg[0]?.count || 0,
        unpaidBookingsCount: unpaidCount,
      };
    }

    const paidTxns = mem.transactions.filter(
      (t) => t.type === 'Booking Payment' && t.status === 'Completed'
    );
    const totalSimulatedRevenue = paidTxns.reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const unpaidBookingsCount = mem.bookings.filter(
      (b) => b.paymentStatus !== 'Paid' && b.status !== 'Cancelled'
    ).length;
    return {
      totalSimulatedRevenue,
      paidBookingsCount: paidTxns.length,
      unpaidBookingsCount,
    };
  },

  // PROVIDER AVAILABILITY & SLOT CONFLICT PREVENTION
  async updateProviderAvailability(userId, { days, slots }) {
    if (isMongoConnected()) {
      const user = await User.findById(userId);
      if (!user) return null;
      const existing = user.providerProfile ? user.providerProfile.toObject() : {};
      user.providerProfile = {
        ...existing,
        availability: { days, slots },
      };
      await user.save();
      return sanitizeUser(user);
    }

    const user = mem.users.find((u) => u._id === String(userId));
    if (!user) return null;
    user.providerProfile = {
      ...(user.providerProfile || {}),
      availability: { days, slots },
    };
    user.updatedAt = new Date().toISOString();
    return sanitizeUser(user);
  },

  async isSlotBooked({ providerId, scheduledDate, scheduledTime }) {
    if (isMongoConnected()) {
      const found = await Booking.findOne({
        providerId,
        scheduledDate,
        scheduledTime,
        status: { $ne: 'Cancelled' },
      })
        .select('_id')
        .exec();
      return Boolean(found);
    }
    return mem.bookings.some(
      (b) =>
        b.providerId === String(providerId) &&
        b.scheduledDate === scheduledDate &&
        b.scheduledTime === scheduledTime &&
        b.status !== 'Cancelled'
    );
  },

  async getBookedSlotsForDate({ providerId, scheduledDate }) {
    if (isMongoConnected()) {
      const docs = await Booking.find({
        providerId,
        scheduledDate,
        status: { $ne: 'Cancelled' },
      })
        .select('scheduledTime')
        .exec();
      return [...new Set(docs.map((d) => d.scheduledTime))];
    }
    return [
      ...new Set(
        mem.bookings
          .filter(
            (b) =>
              b.providerId === String(providerId) &&
              b.scheduledDate === scheduledDate &&
              b.status !== 'Cancelled'
          )
          .map((b) => b.scheduledTime)
      ),
    ];
  },

  // REVIEWS & RATING AGGREGATION
  async createReview({ bookingId, customerId, providerId, serviceTitle = '', rating, comment = '' }) {
    const cleanRating = Math.max(1, Math.min(5, Math.round(Number(rating))));

    if (isMongoConnected()) {
      const existing = await Review.findOne({ bookingId }).exec();
      if (existing) return { duplicate: true };

      try {
        const created = await Review.create({
          bookingId,
          customerId,
          providerId,
          serviceTitle,
          rating: cleanRating,
          comment,
        });

        // Recalculate Provider averageRating & totalReviews via MongoDB aggregation
        const agg = await Review.aggregate([
          { $match: { providerId: created.providerId } },
          {
            $group: {
              _id: '$providerId',
              averageRating: { $avg: '$rating' },
              totalReviews: { $sum: 1 },
            },
          },
        ]);

        const averageRating = agg[0] ? Math.round(agg[0].averageRating * 10) / 10 : cleanRating;
        const totalReviews = agg[0] ? agg[0].totalReviews : 1;

        await User.findByIdAndUpdate(providerId, {
          $set: {
            'providerProfile.averageRating': averageRating,
            'providerProfile.totalReviews': totalReviews,
          },
        }).exec();

        const populated = await Review.findById(created._id)
          .populate('customerId', 'name area avatarUrl')
          .exec();
        const obj = populated.toObject();
        return {
          duplicate: false,
          review: {
            ...obj,
            _id: String(obj._id),
            id: String(obj._id),
            bookingId: String(obj.bookingId),
            providerId: String(obj.providerId),
            customerId: String(obj.customerId?._id || obj.customerId),
            customerName: obj.customerId?.name || 'Customer',
            customerAvatarUrl: obj.customerId?.avatarUrl || '',
          },
          providerRating: { averageRating, totalReviews },
        };
      } catch (err) {
        if (err && err.code === 11000) return { duplicate: true };
        throw err;
      }
    }

    if (mem.reviews.some((r) => r.bookingId === String(bookingId))) {
      return { duplicate: true };
    }
    const customer = mem.users.find((u) => u._id === String(customerId));
    const review = {
      _id: genId(),
      bookingId: String(bookingId),
      customerId: String(customerId),
      providerId: String(providerId),
      serviceTitle,
      rating: cleanRating,
      comment,
      customerName: customer?.name || 'Customer',
      customerAvatarUrl: customer?.avatarUrl || '',
      createdAt: new Date().toISOString(),
    };
    mem.reviews.unshift(review);

    const providerReviews = mem.reviews.filter((r) => r.providerId === String(providerId));
    const totalReviews = providerReviews.length;
    const sum = providerReviews.reduce((acc, r) => acc + r.rating, 0);
    const averageRating = totalReviews ? Math.round((sum / totalReviews) * 10) / 10 : 0;

    const provider = mem.users.find((u) => u._id === String(providerId));
    if (provider) {
      provider.providerProfile = {
        ...(provider.providerProfile || {}),
        averageRating,
        totalReviews,
      };
    }

    return {
      duplicate: false,
      review: { ...review, id: review._id },
      providerRating: { averageRating, totalReviews },
    };
  },

  async listProviderReviews(providerId) {
    if (isMongoConnected()) {
      const docs = await Review.find({ providerId })
        .populate('customerId', 'name area avatarUrl')
        .sort({ createdAt: -1 })
        .limit(50)
        .exec();
      return docs.map((d) => {
        const obj = d.toObject();
        return {
          ...obj,
          _id: String(obj._id),
          id: String(obj._id),
          bookingId: String(obj.bookingId),
          providerId: String(obj.providerId),
          customerId: String(obj.customerId?._id || obj.customerId),
          customerName: obj.customerId?.name || 'Customer',
          customerAvatarUrl: obj.customerId?.avatarUrl || '',
        };
      });
    }
    return mem.reviews
      .filter((r) => r.providerId === String(providerId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 50)
      .map((r) => ({ ...r, id: r._id }));
  },

  async listCustomerReviews(customerId) {
    if (isMongoConnected()) {
      const docs = await Review.find({ customerId })
        .sort({ createdAt: -1 })
        .exec();
      return docs.map((d) => {
        const obj = d.toObject();
        return {
          ...obj,
          _id: String(obj._id),
          id: String(obj._id),
          bookingId: String(obj.bookingId),
          providerId: String(obj.providerId),
          customerId: String(obj.customerId),
        };
      });
    }
    return mem.reviews
      .filter((r) => r.customerId === String(customerId))
      .map((r) => ({ ...r, id: r._id }));
  },
};

export default store;
