import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrGlSubheadVersionRow } from '@common/database/models/crr-gl-subhead-version-row.model';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import {
  TCrrDomainView,
  TCrrSubcategoryView,
  TCrrGlSubheadVersionView,
  TCrrGlSubheadView,
  TGLSubheadVersionCsvColumn,
  TCrrGlSubheadVersionRowView,
  TOrgResolve,
  TRowValidationWithErrors,
} from '@common/types/crr.types';
import { TUserBase } from '@common/types/user.types';
import { uploadCRRGlSubheadVersionViaCsvDto } from '@modules/crr/dto/upload-crr-gl-subhead-version.dto';
import {
  formatDecimalForCsv,
  formatPeriodForCsv,
  normalizeDecimal,
  normalizePeriod,
} from '@modules/crr/dto/utils';
import { CreationAttributes } from 'sequelize';

export const toGlSubheadVersionRowView = (
  p: CrrGlSubheadVersionRow,
): TCrrGlSubheadVersionRowView => {
  const divisionSN =
    p.divisionRel?.shortName ??
    p.divisionSnapshot?.shortName ??
    p.businessFunction ??
    '';
  const departmentSN =
    p.departmentRel?.shortName ??
    p.departmentSnapshot?.shortName ??
    p.department ??
    '';

  return {
    id: p.id,
    recordId: p.recordId,
    function: divisionSN,
    department: departmentSN,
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
  };
};

export const toGlSubheadVersionView = (
  p: CrrGlSubheadVersion,
): TCrrGlSubheadVersionView => ({
  id: p.id,
  versionNumber: p.versionNumber,
  isDeleted: p.isDeleted,
  fileName: p.fileName,
  uploadBatchId: p.uploadBatchId,
  createdByUser: p.creator
    ? ({
        id: p.creator.id,
        email: p.creator.email,
        firstName: p.creator.firstName,
        lastName: p.creator.lastName,
      } as TUserBase)
    : p.createdBySnapshot
      ? p.createdBySnapshot
      : null,
  createdAt: p.createdAt.toISOString(),
  isValidated: p.isValidated,
  isActual: p.isActual,
  versionRows: (p.versionRows ?? []).map(toGlSubheadVersionRowView),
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

export const toGlSubheadVersionRowCreate = (
  dto: uploadCRRGlSubheadVersionViaCsvDto,
  params: {
    versionId: number;
    resolved?: TOrgResolve;
  },
): CreationAttributes<CrrGlSubheadVersionRow> => {
  const r = params.resolved;
  return {
    versionId: params.versionId,

    divisionId: r?.divisionId ?? null,
    departmentId: r?.departmentId ?? null,
    divisionSnapshot: r?.divisionSnapshot ?? null,
    departmentSnapshot: r?.departmentSnapshot ?? null,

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

export const toCsvRowFromVersionRow = (
  vr: CrrGlSubheadVersionRow,
  header: CrrGlSubheadVersion,
): Record<TGLSubheadVersionCsvColumn, string> => {
  const departmentSN =
    vr.departmentRel?.shortName ??
    vr.departmentSnapshot?.shortName ??
    vr.department ??
    '';
  const businessFunctionSN =
    vr.divisionRel?.shortName ??
    vr.divisionSnapshot?.shortName ??
    vr.businessFunction ??
    '';

  return {
    Record_ID: vr.recordId ?? '',
    Function: String(businessFunctionSN) ?? '',
    Department: String(departmentSN) ?? '',
    Cost_Domain: vr.costDomain ?? '',
    Cost_Subcategory: vr.costSubcategory ?? '',
    Cost_Item_Name: vr.costItemName ?? '',
    Vendor_Name: vr.vendorName ?? '',
    GL_Account: vr.glAccount ?? '',
    Cost_Center: vr.costCenter ?? '',
    Period: formatPeriodForCsv(vr.period),
    Amount: formatDecimalForCsv(vr.amount),
    Currency: String(vr.currency ?? ''),
    Quantity: formatDecimalForCsv(vr.quantity),
    Unit_Cost: formatDecimalForCsv(vr.unitCost),
    Budget_Amount: formatDecimalForCsv(vr.budgetAmount),
    Variance: vr.variance ?? '',
    Source_System: vr.sourceSystem ?? '',
    Upload_Batch_ID:
      header.uploadBatchId != null ? String(header.uploadBatchId) : '',
    PO_Number: vr.poNumber ?? '',
    Asset_ID: vr.assetId ?? '',
    License_SKU: vr.licenseSku ?? '',
    Project_ID: vr.projectId ?? '',
    Notes: vr.notes ?? '',
  };
};

export function toValidationRow(
  vr: CrrGlSubheadVersionRow,
  version: CrrGlSubheadVersion,
): TRowValidationWithErrors {
  return {
    raw: toCsvRowFromVersionRow(vr, version),
    errors: vr.validationError ? [vr.validationError] : [],
  };
}
