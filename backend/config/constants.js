export const ROLES = {
  CUSTOMER: 'Customer',
  PROVIDER: 'Provider',
  ADMIN: 'Admin',
};

export const BOOKING_STATUSES = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const ACTIVE_BOOKING_FLOW = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
];

export const STATUS_TRANSITIONS = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

export const SERVICE_CATEGORIES = [
  'Home Services',
  'Health Appointments',
  'Tutoring',
  'Repairs',
];

export const KARACHI_AREAS = [
  'Gulshan-e-Iqbal',
  'Clifton',
  'DHA',
  'PECHS',
  'North Nazimabad',
  'Bahadurabad',
  'Malir Cantt',
  'Johar Town',
];

export const VERIFICATION_STATUSES = {
  UNSUBMITTED: 'unsubmitted',
  PENDING: 'pending',
  VERIFIED: 'verified',
  REJECTED: 'rejected',
};

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const STANDARD_TIME_SLOTS = [
  '09:00 AM',
  '10:30 AM',
  '12:00 PM',
  '02:00 PM',
  '04:00 PM',
  '06:00 PM',
];
