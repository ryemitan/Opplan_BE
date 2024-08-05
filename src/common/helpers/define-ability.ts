import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';

export const defineAbility = (user: User) => {
  const { can, build } = new AbilityBuilder(createMongoAbility);

  // Documents
  can(EPermissionAction.CREATE, 'Document');
  can(EPermissionAction.READ, 'Document');
  can(EPermissionAction.UPDATE, 'Document');
  if (user) can(EPermissionAction.DELETE, 'Document');

  //Job Title
  if (user.roles.some((el) => el.role === ERole.PLATFORM_ADMINISTRATOR)) {
    can(EPermissionAction.CREATE_JOB_TILE, 'JobTitle');
    can(EPermissionAction.GET_JOB_TILES, 'JobTitle');
    can(EPermissionAction.UPDATE_JOB_TILE, 'JobTitle');
    can(EPermissionAction.DELETE_JOB_TILE, 'JobTitle');
  }

  // Operational plan review
  can(EPermissionAction.REQUEST_DOCUMENT_REVIEW, 'OperationalPlanReview');

  return build();
};
