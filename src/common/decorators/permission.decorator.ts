import { EPermissionAction } from '@common/enums/permission-action.enum';
import { defineAbility } from '@common/helpers/define-ability';
import { User } from '@common/helpers/tempUser';
import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  UseGuards,
} from '@nestjs/common';

class CheckPermissionGuard implements CanActivate {
  private readonly action: EPermissionAction;
  private readonly entity: unknown;

  constructor(action: EPermissionAction, entity: unknown) {
    this.action = action;
    this.entity = entity;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = new User(1); // Get user for example by DB.findOne()
    const ability = defineAbility(user);

    return ability.can(this.action, this.entity);
  }
}

export function checkPermission(action: EPermissionAction, entity: unknown) {
  return applyDecorators(UseGuards(new CheckPermissionGuard(action, entity)));
}
