import { EPermissionAction } from '@common/enums/permission-action.enum';
import { OktaAuthGuard } from '@common/guards/okta-auth.guard';
import { defineAbility } from '@common/helpers/define-ability';
import { TExtendedRequest } from '@common/types/extended-request.type';
import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiHttpExceptionRes } from '@common/open-api/decorators/api-http-exception-response.decorator';
import { ApiBearerAuth } from '@nestjs/swagger';

class CheckPermissionGuard implements CanActivate {
  private readonly action: EPermissionAction;
  private readonly entity: unknown;

  constructor(action: EPermissionAction, entity: unknown) {
    this.action = action;
    this.entity = entity;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<TExtendedRequest>().user;
    const ability = defineAbility(user);

    return ability.can(this.action, this.entity);
  }
}

export function CheckPermission(action: EPermissionAction, entity: unknown) {
  return applyDecorators(
    UseGuards(OktaAuthGuard),
    UseGuards(new CheckPermissionGuard(action, entity)),
    ApiHttpExceptionRes(UnauthorizedException),
    ApiBearerAuth(),
  );
}
