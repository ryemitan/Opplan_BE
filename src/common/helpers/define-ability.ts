import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { User } from './tempUser';

export const defineAbility = (user: User) => {
  const { can, build } = new AbilityBuilder(createMongoAbility);

  // Documents
  can(EPermissionAction.CREATE, 'Document');
  can(EPermissionAction.READ, 'Document');
  can(EPermissionAction.UPDATE, 'Document');
  if (user.isSupremeUser) can(EPermissionAction.DELETE, 'Document');

  return build();
};
