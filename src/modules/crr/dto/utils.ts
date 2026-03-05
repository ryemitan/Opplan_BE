import {
  GL_SUBHEAD_VERSION_CSV_COLUMNS,
  TGLSubheadVersionCsvColumn,
  TRowValidationWithErrors,
} from '@common/types/crr.types';

// Decimal-string validator: up to 18 digits, up to 4 decimals
export const CRR_DECIMAL_RE = /^(?:\d{1,18})(?:\.\d{1,4})?$/;

// CRR Period validator: YYYY-MM or YYYY-MM-DD
export const CRR_PERIOD_RE =
  /^(?:\d{4})-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?$/;

// normalization helpers
// normalize "1500" -> "1500.00", "1500.7" -> "1500.70"; preserve leading minus; strip leading zeros in integer part
export function normalizeDecimal(s: string): string {
  const t = String(s).trim();
  const neg = t.startsWith('-');
  const [i0, f0 = ''] = (neg ? t.slice(1) : t).split('.');
  const i = i0.replace(/^0+(?=\d)/, '') || '0';
  const f = (f0 + '00').slice(0, 2);
  return (neg ? '-' : '') + i + '.' + f;
}

// normalize YYYY-MM or YYYY-MM-DD -> YYYY-MM-01 or YYYY-MM-DD
export function normalizeDateString(s: string): string {
  const v = String(s).trim();
  if (/^\d{4}-\d{2}$/.test(v)) return `${v}-01`;
  return v;
}

// YYYY-MM -> YYYY-MM-01
export function normalizePeriod(period: string): string {
  return period.length === 7 ? `${period}-01` : period;
}

// YYYY-MM-01 or YYYY-MM-DD -> YYYY-MM
export function formatPeriodForCsv(period: Date | string): string {
  const s =
    typeof period === 'string' ? period : period.toISOString().slice(0, 10);
  return /\d{4}-\d{2}-01$/.test(s) ? s.slice(0, 7) : s;
}

// format decimal number to string with 2 decimals
export function formatDecimalForCsv(n: number | string): string {
  if (n === null || n === undefined) return '';
  const num = typeof n === 'number' ? n : Number(String(n));
  return Number.isFinite(num) ? num.toFixed(2) : String(n);
}

export function sortCsvRowsDeterministically(
  rows: Array<Record<TGLSubheadVersionCsvColumn, string>>,
) {
  rows.sort((a, b) => {
    for (const k of GL_SUBHEAD_VERSION_CSV_COLUMNS) {
      const va = a[k] ?? '';
      const vb = b[k] ?? '';
      if (va < vb) return -1;
      if (va > vb) return 1;
    }
    return 0;
  });
}

// temp for error reports
export function sortValidationRowsDeterministically(
  rows: TRowValidationWithErrors[],
) {
  rows.sort((a, b) => {
    for (const k of GL_SUBHEAD_VERSION_CSV_COLUMNS) {
      const va = a.raw[k] ?? '';
      const vb = b.raw[k] ?? '';
      if (va < vb) return -1;
      if (va > vb) return 1;
    }
    return 0;
  });
}
