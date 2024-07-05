import { EPermissionAction } from '@common/enums/permission-action.enum';
import { checkPermission } from '@common/decorators/permission.decorator';
import { UserService } from '@modules/user/user.service';
import { Controller, Get } from '@nestjs/common';

@Controller('user')
export class UserController {
  constructor(protected readonly usersService: UserService) {}

  @Get('/hello')
  @checkPermission(EPermissionAction.UPDATE, 'Document')
  hello(): string {
    return this.usersService.hello();
  }
}
