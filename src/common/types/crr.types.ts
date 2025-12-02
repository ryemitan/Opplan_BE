import { TUserBase } from './user.types';

export type TCrrSubcategoryVersionView = {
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
  currency: string;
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

  // addtional fields
  createdByUser: TUserBase | null;

  // ommitted fields
  // createdBy: number;
  // createdBySnapshot: object;
  // hash: string;
  // hashVersion: number;
  // subcategoryId: number;
};

export type TCrrSubcategoryView = {
  id: number;
  name: string;
  description: string;
  versions: TCrrSubcategoryVersionView[];
};

export type TCrrDomainView = {
  id: number;
  name: string;
  subcategories: TCrrSubcategoryView[];
};

export type TCrrHierarchyTreeResponse = {
  domains: TCrrDomainView[];
};
