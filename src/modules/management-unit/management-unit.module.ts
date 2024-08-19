import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ManagementUnitService } from '@modules/management-unit/management-unit.service';
import { UniqueShortNames } from '@common/database/models/unique-short-names.model';
import { UniqueShortNamesRepository } from '@modules/management-unit/repositories/unique-short-names.repository';

@Module({
  imports: [SequelizeModule.forFeature([UniqueShortNames])],
  providers: [ManagementUnitService, UniqueShortNamesRepository],
  exports: [ManagementUnitService],
})
export class ManagementUnitModule {}
