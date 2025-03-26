import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SystemService } from '@modules/system/system.service';
import { SystemController } from '@modules/system/system.controller';
import { SystemSettingRepository } from '@modules/system/system-setting.repository';
import { SystemSetting } from '@common/database/models/system-setting.model';

@Module({
  imports: [SequelizeModule.forFeature([SystemSetting])],
  providers: [SystemService, SystemSettingRepository],
  controllers: [SystemController],
})
export class SystemModule {}
