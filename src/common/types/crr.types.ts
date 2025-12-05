import { TUserBase } from './user.types';
import { ECurrenciesISO4217 } from '@common/enums/currencies-iso4217.enum';

export type TCrrGlSubheadVersionView = {
  id: number;
  versionNumber: number;
  isDeleted: boolean;
  fileName: string;
  uploadBatchId: number;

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
  currency: ECurrenciesISO4217;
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

  // additional fields
  createdByUser: TUserBase;
  createdAt: string;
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

export type TProcessUploadResult = TProcessUploadOk | TProcessUploadCsvError;
