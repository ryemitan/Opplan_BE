import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { TExtendedRequest } from '@common/types/extended-request.type';
import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import {
  ObjectivePermissionEntity,
  PermissionEntity,
} from '@common/permissions/entities';
import { CaslAbilityFactory } from '@common/helpers/caslAbilityFactory';

export interface CheckPermissionMetadata {
  action: EPermissionAction;
  entity: PermissionEntity;
}

@Injectable()
export class CheckPermissionGuard implements CanActivate {
  constructor(private readonly caslAbilityFactory: CaslAbilityFactory) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<TExtendedRequest>();
    const { action, entity } = this.getMetadata(context);
    const ability = await this.caslAbilityFactory.defineAbility(
      request.user,
      entity,
      action,
    );

    switch (entity) {
      case ObjectivePermissionEntity:
        switch (action) {
          case EPermissionAction.CREATE:
            return ability.can(
              action,
              new entity({
                tierId: request.body.tierId,
                divisionIds: request.body.divisionId && [
                  request.body.divisionId,
                ],
                departmentIds: request.body.departmentId && [
                  request.body.departmentId,
                ],
              }),
            );
          case EPermissionAction.UPDATE:
            return ability.can(
              action,
              new entity({
                tierId: request.body.tierId,
                objectiveIds: Number(request.params.id),
              }),
            );
          // The bodyless objective mutations. Their subject is the route param
          // ONLY: reading `request.body.tierId` here (as the UPDATE branch above
          // must, to check the target rung) is what made retire/reactivate 403
          // for every role whose grant carries a `tierId` condition, since these
          // routes send no body at all.
          case EPermissionAction.DELETE:
          case EPermissionAction.RETIRE_OBJECTIVE:
          case EPermissionAction.REACTIVATE_OBJECTIVE:
            return ability.can(
              action,
              new entity({
                objectiveIds: Number(request.params.id),
              }),
            );
          default:
            break;
        }
        break;
      default:
        break;
    }

    return ability.can(action, entity);
  }

  private getMetadata(context: ExecutionContext): CheckPermissionMetadata {
    return Reflect.getMetadata('check_permission', context.getHandler());
  }
}

export function CheckPermission(
  action: EPermissionAction,
  entity: PermissionEntity,
) {
  return applyDecorators(
    SetMetadata('check_permission', { action, entity }),
    UseGuards(OktaAuthGuard, CheckPermissionGuard),
    ApiBearerAuth(),
  );
}
