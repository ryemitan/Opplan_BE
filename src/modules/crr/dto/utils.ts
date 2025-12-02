import { ECRRSubcategoryVersionFunction as F } from '@common/enums/crr-subcategory-version-function.enum';

/** Decimal-string validator: up to 18 digits, up to 4 decimals */
export const CRR_DECIMAL_RE = /^(?:\d{1,18})(?:\.\d{1,4})?$/;

/** CRR Period validator: YYYY-MM or YYYY-MM-DD,*/
export const CRR_PERIOD_RE =
  /^(?:\d{4})-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?$/;

/** CRR Function enum canonicalization */
const FUNCTION_CANON: Record<string, F> = {
  stpd: F.STPD,
  inte: F.INTE,
  finance: F.FINANCE,
  procurement: F.PROCUREMENT,
  compliance: F.COMPLIANCE,
  hr: F.HR,
  marketing: F.MARKETING,
  administration: F.ADMINISTRATION,
};
export function canonFunction(value: unknown): F {
  const k = String(value ?? '')
    .trim()
    .toLowerCase();
  const mapped = FUNCTION_CANON[k];
  return mapped;
}
