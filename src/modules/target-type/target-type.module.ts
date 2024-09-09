import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { TargetType } from '@common/database/models/target-type.model';
import { TargetTypeService } from '@modules/target-type/target-type.service';
import { TargetTypeController } from '@modules/target-type/target-type.controller';
import { TargetTypeRepository } from '@modules/target-type/target-type.repository';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [SequelizeModule.forFeature([TargetType]), UserModule],
  providers: [TargetTypeService, TargetTypeRepository],
  controllers: [TargetTypeController],
  exports: [TargetTypeService],
})
export class TargetTypeModule {}
