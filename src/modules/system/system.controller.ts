import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiParam, ApiTags } from '@nestjs/swagger';
import { UpdateSystemSettingsDto } from '@modules/system/dto/update-system-settings.dto';
import { SystemService } from '@modules/system/system.service';
import { SystemSetting } from '@common/database/models/system-setting.model';
import { EAllowedSystemSettingKeys } from '@modules/system/enums/allowed-system-settings-keys.enum';

@ApiTags('System')
@Controller('system')
export class SystemController {
  constructor(protected readonly systemService: SystemService) {}

  @ApiParam({ name: 'key', example: 'support_email' })
  @Get('settings/:key')
  async getSetting(@Param('key') key: EAllowedSystemSettingKeys): Promise<Partial<SystemSetting>> {
    return this.systemService.getSetting(key);
  }

  @ApiParam({ name: 'key', example: 'support_email' })
  @Put('settings/:key')
  storeSetting(
    @Param('key') key: EAllowedSystemSettingKeys,
    @Body() dto: UpdateSystemSettingsDto,
  ): Promise<void> {
    return this.systemService.storeSetting(key, dto.value);
  }
}
