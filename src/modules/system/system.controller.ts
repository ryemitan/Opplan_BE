import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UpdateSystemSettingsDto } from '@modules/system/dto/update-system-settings.dto';
import { SystemService } from '@modules/system/system.service';
import { SystemSetting } from '@common/database/models/system-setting.model';
import { EAllowedSystemSettingKeys } from '@modules/system/enums/allowed-system-settings-keys.enum';
import { SystemSettingsPermissionEntity } from '@common/permissions/entities';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { GetUser } from '@common/decorators/get-user.decorator';
import { User } from '@common/database/models/user.model';

@ApiTags('System')
@Controller('system')
export class SystemController {
  constructor(protected readonly systemService: SystemService) {}

  @ApiParam({ name: 'key', example: 'support_email' })
  @CheckPermission(EPermissionAction.READ, SystemSettingsPermissionEntity)
  @Get('settings/:key')
  async getSetting(
    @Param('key') key: EAllowedSystemSettingKeys,
  ): Promise<Partial<SystemSetting>> {
    return this.systemService.getSetting(key);
  }

  @ApiOperation({
    summary: 'Update a system setting',
    description:
      'Requires MANIPULATE_SYSTEM_SETTINGS (Platform Administrator). ' +
      'When "key" is "op_plan_archive_retention_years", "value" must be a string of digits ' +
      'representing a positive integer years count of at least 3; otherwise the API returns 400 ' +
      'with error_code 170 and message "Must be an integer number greater than 2".',
  })
  @ApiParam({ name: 'key', example: 'support_email' })
  @ApiResponse({
    status: 400,
    description:
      'Invalid body for "op_plan_archive_retention_years" (not a positive integer, or less than 3).',
  })
  @CheckPermission(
    EPermissionAction.MANIPULATE_SYSTEM_SETTINGS,
    SystemSettingsPermissionEntity,
  )
  @Put('settings/:key')
  storeSetting(
    @Param('key') key: EAllowedSystemSettingKeys,
    @Body() dto: UpdateSystemSettingsDto,
    @GetUser() user: User,
  ): Promise<void> {
    return this.systemService.storeSetting(key, dto.value, user);
  }
}
