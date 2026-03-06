import { uploadCRRGlSubheadVersionViaCsvDto } from './upload-crr-gl-subhead-version.dto';
import { normalizeDecimal, normalizePeriod } from './utils';
import * as crypto from 'node:crypto';

export type HashPayloadV1 = {
  recordId: string;
  businessFunction: string;
  department: string;
  costDomain: string;
  costSubcategory: string;
  costItemName: string;
  vendorName: string;
  glAccount: string;
  costCenter: string;
  period: string; // canonical YYYY-MM-DD
  amount: string; // decimal as string
  currency: string; // ISO 4217
  quantity: string; // decimal as string
  unitCost: string; // decimal as string
  budgetAmount: string; // decimal as string
  variance: string;
  sourceSystem: string;
  poNumber: string;
  assetId: string;
  licenseSku: string;
  projectId: string;
  notes: string;
};

const HASH_FIELDS_ORDER: (keyof HashPayloadV1)[] = [
  'recordId',
  'businessFunction',
  'department',
  'costDomain',
  'costSubcategory',
  'costItemName',
  'vendorName',
  'glAccount',
  'costCenter',
  'period',
  'amount',
  'currency',
  'quantity',
  'unitCost',
  'budgetAmount',
  'variance',
  'sourceSystem',
  'poNumber',
  'assetId',
  'licenseSku',
  'projectId',
  'notes',
];

export const HASH_VERSION = 1 as const;

export function normalizeDtosForHashingV1(
  d: uploadCRRGlSubheadVersionViaCsvDto,
): HashPayloadV1 {
  const period = normalizePeriod(d['Period']);
  const amount = normalizeDecimal(d['Amount']);
  const quantity = normalizeDecimal(d['Quantity']);
  const unitCost = normalizeDecimal(d['Unit_Cost']);
  const budget = normalizeDecimal(d['Budget_Amount']);
  const currency = String(d['Currency'] ?? '')
    .trim()
    .toUpperCase();

  return {
    recordId: d['Record_ID'],
    businessFunction: d['Function'],
    department: d['Department'],
    costDomain: d['Cost_Domain'],
    costSubcategory: d['Cost_Subcategory'],
    costItemName: d['Cost_Item_Name'],
    vendorName: d['Vendor_Name'],
    glAccount: d['GL_Account'],
    costCenter: d['Cost_Center'],
    period,
    amount: amount,
    currency: currency,
    quantity: quantity,
    unitCost: unitCost,
    budgetAmount: budget,
    variance: d['Variance'],
    sourceSystem: d['Source_System'],
    poNumber: d['PO_Number'],
    assetId: d['Asset_ID'],
    licenseSku: d['License_SKU'],
    projectId: d['Project_ID'],
    notes: d['Notes'],
  };
}

export function computeHashV1(payloads: HashPayloadV1[]): string {
  const sorted = [...payloads].sort((a, b) => {
    for (const k of HASH_FIELDS_ORDER) {
      if (a[k] < b[k]) return -1;
      if (a[k] > b[k]) return 1;
    }
    return 0;
  });

  const hash = crypto.createHash('sha256');
  for (const p of sorted) {
    hash.update(HASH_FIELDS_ORDER.map((k) => p[k] ?? '').join('\x1F'));
    hash.update('\x1E'); // record separator
  }
  return hash.digest('hex');
}
