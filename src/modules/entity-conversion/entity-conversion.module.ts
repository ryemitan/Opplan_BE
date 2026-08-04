import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { Unit } from '@common/database/models/unit.model';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { WorkProgramToDepartment } from '@common/database/models/work-programs-to-departments.model';
import { WorkProgramToDivision } from '@common/database/models/work-programs-to-divisions.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { UserModule } from '@modules/user/user.module';
import { UserRoleModule } from '@modules/user-role/user-role.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';
import { EntityConversionService } from '@modules/entity-conversion/entity-conversion.service';
import { EntityConversionRepository } from '@modules/entity-conversion/entity-conversion.repository';
import { EntityConversionController } from '@modules/entity-conversion/entity-conversion.controller';
import { EntityConversionDivisionController } from '@modules/entity-conversion/entity-conversion-division.controller';

/**
 * AOP-4875 — Department <-> Division conversion (archive + recreate). Owns the
 * transactional conversion orchestration so the Department and Division module
 * surfaces stay unchanged; the controllers (P4/P5) delegate here.
 */
@Module({
  imports: [
    SequelizeModule.forFeature([
      Department,
      Division,
      RoleAssignment,
      Unit,
      WorkEntity,
      WorkProgramToDepartment,
      WorkProgramToDivision,
      ObjectiveToDepartment,
      ObjectiveToDivision,
    ]),
    DivisionModule,
    DepartmentModule,
    ClusterModule,
    UserModule,
    UserRoleModule,
    OperationPlanModule,
  ],
  controllers: [EntityConversionController, EntityConversionDivisionController],
  providers: [EntityConversionService, EntityConversionRepository],
  exports: [EntityConversionService],
})
export class EntityConversionModule {}
