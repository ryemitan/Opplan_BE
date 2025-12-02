import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrSubcategoryVersion } from '@common/database/models/crr-subcategory-version.model';
import {
  TCrrDomainView,
  TCrrSubcategoryView,
  TCrrSubcategoryVersionView,
} from '@common/types/crr.types';
import { TUserBase } from '@common/types/user.types';

export const toSubcategoryVersion = (
  p: CrrSubcategoryVersion,
): TCrrSubcategoryVersionView => ({
  id: p.id,
  versionNumber: p.versionNumber,
  isDeleted: p.isDeleted,
  fileName: p.fileName,
  uploadBatchId: p.uploadBatchId,

  function: p.businessFunction,
  department: p.department,
  costDomain: p.costDomain,
  costSubcategory: p.costSubcategory,
  costItemName: p.costItemName,
  vendorName: p.vendorName,
  glAccount: p.glAccount,
  costCenter: p.costCenter,
  period: String(p.period).slice(0, 7), // transform to YYYY-MM
  amount: p.amount, // transform to string?
  currency: p.currency,
  quantity: p.quantity, // transform to string?
  unitCost: p.unitCost, // transform to string?
  budgetAmount: p.budgetAmount, // transform to string?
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
});

export const toDomainTreeView = (domains: CrrDomain[]): TCrrDomainView[] =>
  domains.map((d) => {
    const dp = d.get({ plain: true }) as any;
    const subcategories: TCrrSubcategoryView[] = (dp.subcategories ?? []).map(
      (sc: any) => ({
        id: sc.id,
        name: sc.name,
        description: sc.description,
        versions: (sc.versions ?? []).map(toSubcategoryVersion),
      }),
    );
    return { id: dp.id, name: dp.name, subcategories };
  });
