import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import {
  TCrrDomainView,
  TCrrSubcategoryView,
  TCrrGlSubheadVersionView,
  TCrrGlSubheadView,
  TGLSubheadVersionCsvColumn,
} from '@common/types/crr.types';
import { TUserBase } from '@common/types/user.types';
import { HASH_VERSION } from '@modules/crr/dto/hash';
import { uploadCRRGlSubheadVersionViaCsvDto } from '@modules/crr/dto/upload-crr-subcategory-version.dto';
import {
  formatDecimalForCsv,
  formatPeriodForCsv,
  normalizeDecimal,
  normalizePeriod,
} from '@modules/crr/dto/utils';
import { CreationAttributes } from 'sequelize';

export const toGlSubheadVersionView = (
  p: CrrGlSubheadVersion,
): TCrrGlSubheadVersionView => ({
  id: p.id,
  versionNumber: p.versionNumber,
  isDeleted: p.isDeleted,
  fileName: p.fileName,
  uploadBatchId: p.uploadBatchId,

  recordId: p.recordId,
  function: p.businessFunction,
  department: p.department,
  costDomain: p.costDomain,
  costSubcategory: p.costSubcategory,
  costItemName: p.costItemName,
  vendorName: p.vendorName,
  glAccount: p.glAccount,
  costCenter: p.costCenter,
  period: String(p.period).slice(0, 7), // transform to YYYY-MM
  amount: p.amount,
  currency: p.currency,
  quantity: p.quantity,
  unitCost: p.unitCost,
  budgetAmount: p.budgetAmount,
  variance: p.variance,
  sourceSystem: p.sourceSystem,
  poNumber: p.poNumber,
  assetId: p.assetId,
  licenseSku: p.licenseSku,
  projectId: p.projectId,
  notes: p.notes,

  // additional fields
  createdByUser: p.creator
    ? ({
        id: p.creator.id,
        email: p.creator.email,
        firstName: p.creator.firstName,
        lastName: p.creator.lastName,
      } as TUserBase)
    : null,
  createdAt: p.createdAt.toISOString(),
});

export const toDomainTreeView = (domains: CrrDomain[]): TCrrDomainView[] =>
  domains.map(
    (d): TCrrDomainView => ({
      id: d.id,
      name: d.name,
      subcategories: (d.subcategories ?? []).map(
        (sc): TCrrSubcategoryView => ({
          id: sc.id,
          name: sc.name,
          glSubheads: (sc.glSubheads ?? []).map(
            (gls): TCrrGlSubheadView => ({
              id: gls.id,
              name: gls.name,
              versions: (gls.versions ?? []).map(toGlSubheadVersionView),
            }),
          ),
        }),
      ),
    }),
  );

export const toGlSubheadVersionCreate = (
  dto: uploadCRRGlSubheadVersionViaCsvDto,
  params: {
    glSubheadId: number;
    versionNumber: number;
    uploadBatchId: number;
    fileName: string;
    createdBy: number | null;
    createdBySnapshot: TUserBase | null;
    hash: string;
  },
): CreationAttributes<CrrGlSubheadVersion> => {
  return {
    glSubheadId: params.glSubheadId,
    versionNumber: params.versionNumber,
    createdBy: params.createdBy,
    createdBySnapshot: params.createdBySnapshot,
    isDeleted: false,
    hash: params.hash,
    hashVersion: HASH_VERSION,
    fileName: params.fileName,
    uploadBatchId: params.uploadBatchId,

    recordId: dto['Record_ID'],
    businessFunction: dto['Function'],
    department: dto['Department'],
    costDomain: dto['Cost_Domain'],
    costSubcategory: dto['Cost_Subcategory'],
    costItemName: dto['Cost_Item_Name'],
    vendorName: dto['Vendor_Name'],
    glAccount: dto['GL_Account'],
    costCenter: dto['Cost_Center'],
    period: normalizePeriod(dto['Period']),
    amount: normalizeDecimal(dto['Amount']),
    currency: dto['Currency'],
    quantity: normalizeDecimal(dto['Quantity']),
    unitCost: normalizeDecimal(dto['Unit_Cost']),
    budgetAmount: normalizeDecimal(dto['Budget_Amount']),
    variance: dto['Variance'],
    sourceSystem: dto['Source_System'],
    poNumber: dto['PO_Number'],
    assetId: dto['Asset_ID'],
    licenseSku: dto['License_SKU'],
    projectId: dto['Project_ID'],
    notes: dto['Notes'],
  };
};

export const toCsvRowFromVersion = (
  v: CrrGlSubheadVersion,
): Record<TGLSubheadVersionCsvColumn, string> => {
  return {
    Record_ID: v.recordId,
    Function: String(v.businessFunction),
    Department: v.department ?? '',
    Cost_Domain: v.costDomain ?? '',
    Cost_Subcategory: v.costSubcategory ?? '',
    Cost_Item_Name: v.costItemName ?? '',
    Vendor_Name: v.vendorName ?? '',
    GL_Account: v.glAccount ?? '',
    Cost_Center: v.costCenter ?? '',
    Period: formatPeriodForCsv(v.period),
    Amount: formatDecimalForCsv(v.amount),
    Currency: String(v.currency ?? ''),
    Quantity: formatDecimalForCsv(v.quantity),
    Unit_Cost: formatDecimalForCsv(v.unitCost),
    Budget_Amount: formatDecimalForCsv(v.budgetAmount),
    Variance: v.variance ?? '',
    Source_System: v.sourceSystem ?? '',
    Upload_Batch_ID: v.uploadBatchId != null ? String(v.uploadBatchId) : '',
    PO_Number: v.poNumber ?? '',
    Asset_ID: v.assetId ?? '',
    License_SKU: v.licenseSku ?? '',
    Project_ID: v.projectId ?? '',
    Notes: v.notes ?? '',
  };
};
