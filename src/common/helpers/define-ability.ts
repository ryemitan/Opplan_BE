import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { User } from '@common/database/models/user.model';

export const defineAbility = (user: User) => {
  const { can, build } = new AbilityBuilder(createMongoAbility);

  // Documents
  can(EPermissionAction.CREATE, 'Document');
  can(EPermissionAction.READ, 'Document');
  can(EPermissionAction.UPDATE, 'Document');
  if (user) can(EPermissionAction.DELETE, 'Document');

  // Operational plan review
  can(EPermissionAction.REQUEST_DOCUMENT_REVIEW, 'OperationalPlanReview');

  return build();
};
