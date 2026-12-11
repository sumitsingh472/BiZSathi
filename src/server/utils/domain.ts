export const IST_TIMEZONE = 'Asia/Kolkata';

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const DATE_YYYYMMDD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's date in Asia/Kolkata (IST) formatted as YYYY-MM-DD.
 */
export function getTodayIST(referenceDate: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(referenceDate);
}

/**
 * Returns YYYY-MM-DD shifted by `daysOffset` relative to IST today.
 */
export function getOffsetDateIST(daysOffset: number, referenceDate: Date = new Date()): string {
  const shifted = new Date(referenceDate.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  return getTodayIST(shifted);
}

/**
 * Normalizes an Indian mobile number by stripping spaces, dashes, and leading +91/0.
 */
export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw: string): boolean {
  return INDIAN_MOBILE_REGEX.test(normalizeIndianMobile(raw));
}

export function isValidGstin(raw: string): boolean {
  return GSTIN_REGEX.test(raw.trim().toUpperCase());
}

/**
 * Converts HH:mm to total minutes since midnight.
 */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Converts minutes since midnight back to HH:mm.
 */
export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Checks if two [start, end) time intervals overlap.
 * Adjacent slots (e.g., 10:00-10:30 and 10:30-11:00) do NOT overlap.
 */
export function doTimeSlotsOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  const a1 = timeToMinutes(startA);
  const a2 = timeToMinutes(endA);
  const b1 = timeToMinutes(startB);
  const b2 = timeToMinutes(endB);
  return a1 < b2 && b1 < a2;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface InvoiceLineInput {
  quantity: number;
  unitPrice: number;
}

export interface InvoiceCalculationInput {
  items: InvoiceLineInput[];
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number;
  taxRate: number;
  amountPaid: number;
}

export interface InvoiceCalculationResult {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID';
}

/**
 * Deterministic server-side invoice financial calculation in INR.
 */
export function calculateInvoiceTotals(input: InvoiceCalculationInput): InvoiceCalculationResult {
  const subtotal = roundCurrency(
    input.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
  );

  let discountAmount = 0;
  if (input.discountType === 'PERCENT') {
    const pct = Math.max(0, Math.min(100, input.discountValue));
    discountAmount = roundCurrency((subtotal * pct) / 100);
  } else {
    discountAmount = roundCurrency(Math.max(0, Math.min(subtotal, input.discountValue)));
  }

  const taxableAmount = roundCurrency(Math.max(0, subtotal - discountAmount));
  const safeTaxRate = Math.max(0, Math.min(50, input.taxRate));
  const taxAmount = roundCurrency((taxableAmount * safeTaxRate) / 100);
  const totalAmount = roundCurrency(taxableAmount + taxAmount);

  const safePaid = roundCurrency(Math.max(0, Math.min(totalAmount, input.amountPaid)));
  const balanceDue = roundCurrency(Math.max(0, totalAmount - safePaid));

  let paymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' = 'UNPAID';
  if (totalAmount === 0 || balanceDue <= 0.009) {
    paymentStatus = 'PAID';
  } else if (safePaid > 0) {
    paymentStatus = 'PARTIALLY_PAID';
  }

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    totalAmount,
    amountPaid: safePaid,
    balanceDue,
    paymentStatus,
  };
}
