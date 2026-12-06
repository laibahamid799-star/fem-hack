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

export const BOOKING_STATUSES = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const ACTIVE_FLOW_STEPS = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
];

export const NEXT_PROVIDER_STATUS = {
  Requested: 'Accepted',
  Accepted: 'On the way',
  'On the way': 'In Progress',
  'In Progress': 'Completed',
};

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(value) {
  if (!value) return '';
  const diffMs = Date.now() - new Date(value).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatFileSize(bytes = 0) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getStatusTextClass(status) {
  switch (status) {
    case 'Completed':
      return 'text-[#24563B]';
    case 'In Progress':
      return 'text-[#1E4D6B]';
    case 'On the way':
      return 'text-[#7A5200]';
    case 'Accepted':
      return 'text-[#125FD6]';
    case 'Cancelled':
      return 'text-[#A62B2B]';
    default:
      return 'text-[#4B554E]';
  }
}

export function getStatusSurfaceClass(status) {
  switch (status) {
    case 'Completed':
      return 'bg-[#E9F3EC] text-[#1F4A33]';
    case 'In Progress':
      return 'bg-[#E8F1F6] text-[#1E4D6B]';
    case 'On the way':
      return 'bg-[#F8F1E1] text-[#7A5200]';
    case 'Accepted':
      return 'bg-[#EFF4F0] text-[#125FD6]';
    case 'Cancelled':
      return 'bg-[#FBEAEA] text-[#A62B2B]';
    default:
      return 'bg-[#F1F3F2] text-[#3F4641]';
  }
}
