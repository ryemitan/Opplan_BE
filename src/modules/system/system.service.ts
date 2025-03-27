import { Injectable } from '@nestjs/common';
import { SystemSettingRepository } from '@modules/system/system-setting.repository';
import { SystemSetting } from '@common/database/models/system-setting.model';

@Injectable()
export class SystemService {
  constructor(
    private readonly systemSettingRepository: SystemSettingRepository,
  ) {}

  async getSetting(key: string): Promise<Partial<SystemSetting>> {
    return this.systemSettingRepository.getSetting(key);
  }

  async storeSetting(key: string, value: string): Promise<void> {
    return this.systemSettingRepository.storeSetting(key, value);
  }
}
