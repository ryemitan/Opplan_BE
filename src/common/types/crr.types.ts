import { uploadCRRGlSubheadVersionViaCsvDto } from '@modules/crr/dto/upload-crr-gl-subhead-version.dto';
import {
  TProcessUploadCsvError,
  TProcessUploadOk,
  TProcessUploadXlsxError,
} from './common.types';
import { RowValidation } from './csv.types';
import { TUserBase } from './user.types';
import { ECrrSupportedCurrencies } from '@modules/crr/constants/crr-supported-currencies.enum';
import { TDepartmentCrrSnapshot } from './department.types';
import { TDivisionCrrSnapshot } from './division.types';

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
  isValidated: boolean;
  isActual: boolean;
  versionRows: TCrrGlSubheadVersionRowView[];
};

export type TCrrGlSubheadVersionViewMinimal = {
  id: number;
  versionNumber: number;
  isActual: boolean;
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

export type TProcessUploadCrrResult =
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

export type TOrgLookups = {
  divByShortName: Map<string, { id: number; shortName: string }>;
  depByShortName: Map<
    string,
    { id: number; shortName: string; divisionId: number | null }
  >;
};

export type TOrgResolve = {
  divisionId: number | null;
  departmentId: number;
  divisionSnapshot: TDivisionCrrSnapshot | null;
  departmentSnapshot: TDepartmentCrrSnapshot;
};

export type TEnrichedCrrValidation =
  RowValidation<uploadCRRGlSubheadVersionViaCsvDto> & {
    resolved?: TOrgResolve;
  };

// temp for error reports
export const GL_SUBHEAD_VERSION_CSV_COLUMNS_WITH_ERRORS = [
  ...GL_SUBHEAD_VERSION_CSV_COLUMNS,
  'Errors',
] as const;
export type TGLSubheadVersionCsvColumnWithErrors =
  (typeof GL_SUBHEAD_VERSION_CSV_COLUMNS_WITH_ERRORS)[number];
export type TRowValidationWithErrors = {
  raw: Record<TGLSubheadVersionCsvColumn, string>;
  errors: string[];
};
