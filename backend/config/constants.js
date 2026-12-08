const ALLOWED_TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];

const ALLOWED_VISIT_TYPES = ['in-person', 'video'];

const ALLOWED_STATUSES = [
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
  'cancelled',
];

const ACTIVE_STATUSES = [
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
];

const NEXT_STATUS_MAP = {
  booked: 'checked-in',
  'checked-in': 'in-consultation',
  'in-consultation': 'completed',
};

/**
 * Computes consultation fee using the MediSlot rule:
 * 80% of consultationFee (rounded to nearest rupee) for video visits,
 * otherwise full consultationFee.
 */
function calculateConsultationFee(consultationFee, visitType) {
  if (visitType === 'video') {
    return Math.round(consultationFee * 0.8);
  }
  return consultationFee;
}

/**
 * Parses a date string/Date and normalizes it to UTC midnight (00:00:00.000Z).
 * Returns null if the date is invalid or rolled over (e.g., 2026-02-31).
 */
function normalizeToUtcMidnight(input) {
  if (!input) return null;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    const isoDateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoDateOnlyMatch) {
      const year = Number(isoDateOnlyMatch[1]);
      const month = Number(isoDateOnlyMatch[2]);
      const day = Number(isoDateOnlyMatch[3]);
      const utcDate = new Date(Date.UTC(year, month - 1, day));
      if (
        utcDate.getUTCFullYear() !== year ||
        utcDate.getUTCMonth() !== month - 1 ||
        utcDate.getUTCDate() !== day
      ) {
        return null;
      }
      return utcDate;
    }
  }

  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
}

/**
 * Returns the clinic's local current date (YYYY-MM-DD), UTC midnight Date for
 * that local day, and current local HH:MM string.
 */
function getClinicNow(timeZone = process.env.CLINIC_TZ || 'Asia/Kolkata') {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const hour = map.hour === '24' ? '00' : map.hour;
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const timeStr = `${hour}:${map.minute}`;

  return {
    dateStr,
    timeStr,
    todayUtcMidnight: normalizeToUtcMidnight(dateStr),
  };
}

function getTodayUtcMidnight() {
  return getClinicNow().todayUtcMidnight;
}

module.exports = {
  ALLOWED_TIME_SLOTS,
  ALLOWED_VISIT_TYPES,
  ALLOWED_STATUSES,
  ACTIVE_STATUSES,
  NEXT_STATUS_MAP,
  calculateConsultationFee,
  normalizeToUtcMidnight,
  getClinicNow,
  getTodayUtcMidnight,
};
