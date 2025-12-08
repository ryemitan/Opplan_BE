import { uploadCRRGlSubheadVersionViaCsvDto } from './upload-crr-subcategory-version.dto';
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

export function computeHashV1(d: uploadCRRGlSubheadVersionViaCsvDto): string {
  const period = normalizePeriod(d['Period']);
  const amount = normalizeDecimal(d['Amount']);
  const quantity = normalizeDecimal(d['Quantity']);
  const unitCost = normalizeDecimal(d['Unit_Cost']);
  const budget = normalizeDecimal(d['Budget_Amount']);
  const currency = String(d['Currency'] ?? '')
    .trim()
    .toUpperCase();

  const hashPayload: HashPayloadV1 = {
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

  const sep = '\x1F';
  const s = HASH_FIELDS_ORDER.map((k) => hashPayload[k] ?? '').join(sep);
  return crypto.createHash('sha256').update(s).digest('hex');
}
