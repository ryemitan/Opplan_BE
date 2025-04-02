import { Injectable, NotFoundException } from '@nestjs/common';
import { SystemSetting } from '@common/database/models/system-setting.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { InjectModel } from '@nestjs/sequelize';
import { EAllowedSystemSettingKeys } from '@modules/system/enums/allowed-system-settings-keys.enum';

@Injectable()
export class SystemSettingRepository extends PostgresAbstractRepository<SystemSetting> {
  constructor(
    @InjectModel(SystemSetting)
    private readonly systemSettingModel: typeof SystemSetting,
  ) {
    super(systemSettingModel);
  }

  async getSetting(
    key: EAllowedSystemSettingKeys,
  ): Promise<Partial<SystemSetting>> {
    const setting = await this.systemSettingModel.findOne({ where: { key } });
    if (!setting) {
      throw new NotFoundException(`Setting '${key}' not found`);
    }

    return { key: setting.key, value: setting.value };
  }

  async storeSetting(key: string, value: string): Promise<void> {
    await this.systemSettingModel.upsert({ key, value });
  }
}
