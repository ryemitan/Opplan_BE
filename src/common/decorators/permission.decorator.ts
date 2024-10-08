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
                divisionIds: request.body.divisionIds,
                departmentIds: request.body.departmentIds,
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
          case EPermissionAction.DELETE:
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
    if (
      entity === ObjectivePermissionEntity &&
      action ===
        EPermissionAction.CREATE[EPermissionAction.CREATE].includes(action)
    ) {
      return ability.can(
        action,
        new entity({
          tierId: request.body.tierId,
          divisionIds: request.body.divisionIds,
          departmentIds: request.body.departmentIds,
        }),
      );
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
