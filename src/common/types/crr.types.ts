import { TUserBase } from './user.types';
import { ECrrSupportedCurrencies } from '@modules/crr/constants/crr-supported-currencies.enum';

export type TCrrGlSubheadVersionRowView = {
  id: number;
  recordId: string;
  function: string;
  department: string;
  costDomain: string;
  costSubcategory: string;
  costItemName: string;
  vendorName: string;
  glAccount: string;
  costCenter: string;
  period: string;
  amount: number;
  currency: ECrrSupportedCurrencies;
  quantity: number;
  unitCost: number;
  budgetAmount: number;
  variance: string;
  sourceSystem: string;
  poNumber: string;
  assetId: string;
  licenseSku: string;
  projectId: string;
  notes: string;
};

export type TCrrGlSubheadVersionView = {
  id: number;
  versionNumber: number;
  isDeleted: boolean;
  fileName: string;
  uploadBatchId: number;
  createdByUser: TUserBase;
  createdAt: string;
  versionRows: TCrrGlSubheadVersionRowView[];
};

export type TCrrGlSubheadView = {
  id: number;
  name: string;
  versions: TCrrGlSubheadVersionView[];
};

export type TCrrSubcategoryView = {
  id: number;
  name: string;
  glSubheads: TCrrGlSubheadView[];
};

export type TCrrDomainView = {
  id: number;
  name: string;
  subcategories: TCrrSubcategoryView[];
};

export type TCrrHierarchyTreeResponse = {
  domains: TCrrDomainView[];
};

export type TProcessUploadOk = {
  result: 'ok';
  inserted: number;
};

export type TProcessUploadCsvError = {
  result: 'csv-error';
  filename: string;
  csv: string;
};

export type TProcessUploadXlsxError = {
  result: 'xlsx-error';
  filename: string;
  xlsx: Buffer;
};

export type TProcessUploadResult =
  | TProcessUploadOk
  | TProcessUploadCsvError
  | TProcessUploadXlsxError;

export const GL_SUBHEAD_VERSION_CSV_COLUMNS = [
  'Record_ID',
  'Function',
  'Department',
  'Cost_Domain',
  'Cost_Subcategory',
  'Cost_Item_Name',
  'Vendor_Name',
  'GL_Account',
  'Cost_Center',
  'Period',
  'Amount',
  'Currency',
  'Quantity',
  'Unit_Cost',
  'Budget_Amount',
  'Variance',
  'Source_System',
  'Upload_Batch_ID',
  'PO_Number',
  'Asset_ID',
  'License_SKU',
  'Project_ID',
  'Notes',
] as const;

export type TGLSubheadVersionCsvColumn =
  (typeof GL_SUBHEAD_VERSION_CSV_COLUMNS)[number];
