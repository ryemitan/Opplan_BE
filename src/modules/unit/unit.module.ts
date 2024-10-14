import { Module } from '@nestjs/common';
import { UnitService } from './unit.service';
import { UnitController } from './unit.controller';
import { UnitRepository } from '@modules/unit/repositories/unit.repository';
import { SequelizeModule } from '@nestjs/sequelize';
import { Unit } from '@common/database/models/unit.model';
import { User } from '@common/database/models/user.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { UserModule } from '@modules/user/user.module';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';
import { ManagementUnitModule } from '@modules/management-unit/management-unit.module';

@Module({
  imports: [
    SequelizeModule.forFeature([Unit, User, Division, Department]),
    UserModule,
    DivisionModule,
    DepartmentModule,
    ManagementUnitModule,
  ],
  controllers: [UnitController],
  providers: [UnitService, UnitRepository],
  exports: [UnitService],
})
export class UnitModule {}
