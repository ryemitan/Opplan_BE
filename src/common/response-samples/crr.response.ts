import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';
import { userBaseMinimal } from '@common/response-samples/user.response';
import { ECRRGlSubheadVersionFunction } from '@common/enums/crr-subcategory-version-function.enum';
import {
  TCrrDomainView,
  TCrrGlSubheadVersionRowView,
  TCrrGlSubheadVersionView,
  TCrrGlSubheadView,
  TCrrSubcategoryView,
} from '@common/types/crr.types';
import { ECrrSupportedCurrencies } from '@modules/crr/constants/crr-supported-currencies.enum';

export const crrGlSubheadVersionRowView: TCrrGlSubheadVersionRowView = {
  id: 1,
  recordId: 'REC001',
  function: ECRRGlSubheadVersionFunction.STPD,
  department: 'Finance',
  costDomain: 'Buildings and facilities',
  costSubcategory: 'Rent',
  costItemName: 'Office Rent - NYC',
  vendorName: 'Landlord Inc.',
  glAccount: 'GL12345',
  costCenter: 'CC67890',
  period: '2024-01',
  amount: 10000.0,
  currency: ECrrSupportedCurrencies.USD,
  quantity: 1.0,
  unitCost: 10000.0,
  budgetAmount: 10000.0,
  variance: '0%',
  sourceSystem: 'SAP',
  poNumber: 'PO123456',
  assetId: 'A7890',
  licenseSku: 'N/A',
  projectId: 'P4567',
  notes: 'Monthly office rent payment',
};

export const crrGlSubheadVersionView: TCrrGlSubheadVersionView = {
  id: 1,
  versionNumber: 1,
  isDeleted: false,
  fileName: 'crr_gl_subhead_v1.csv',
  uploadBatchId: 1,
  createdByUser: {
    ...userBaseMinimal,
  },
  createdAt: '2024-01-15T10:00:00.000Z',
  versionRows: [crrGlSubheadVersionRowView],
};

export const crrGlSubheadView: TCrrGlSubheadView = {
  id: 1,
  name: 'Office Rent - NYC',
  versions: [crrGlSubheadVersionView],
};

export const crrSubcategoryView: TCrrSubcategoryView = {
  id: 1,
  name: 'Rent',
  glSubheads: [crrGlSubheadView],
};

export const crrDomainView: TCrrDomainView = {
  id: 1,
  name: 'Buildings and facilities',
  subcategories: [crrSubcategoryView],
};

export const getCrrHierarchyTreeResponse: IBaseResponseSample = {
  status: 200,
  description: 'Get complete Cost Reference Repository hierarchy tree',
  schema: {
    example: {
      domains: [crrDomainView],
    },
  },
};
