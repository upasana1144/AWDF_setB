export const TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];

export const APPOINTMENT_STATUSES = [
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
  'cancelled',
];

export const STATUS_LABELS = {
  booked: 'Booked',
  'checked-in': 'Checked In',
  'in-consultation': 'In Consultation',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const STATUS_COLOUR_MAP = {
  booked: { bg: '#dbeafe', text: '#1d4ed8', border: '#93c5fd', symbol: '●' },
  'checked-in': { bg: '#ccfbf1', text: '#0f766e', border: '#5eead4', symbol: '◐' },
  'in-consultation': { bg: '#ffedd5', text: '#c2410c', border: '#fdba74', symbol: '◆' },
  completed: { bg: '#dcfce7', text: '#15803d', border: '#86efac', symbol: '✓' },
  cancelled: { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1', symbol: '✕' },
};

export const VISIT_TYPES = ['in-person', 'video'];

export const VISIT_TYPE_LABELS = {
  'in-person': 'In-Person',
  video: 'Video',
};

export function formatCurrencyINR(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '—';
  }
  return `₹${Number(amount).toLocaleString('en-IN')}`;
}

export function formatDateDDMMYYYY(rawDate) {
  if (!rawDate) return 'N/A';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate);
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const year = parsed.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function getLocalTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalCurrentTimeHHMM() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
