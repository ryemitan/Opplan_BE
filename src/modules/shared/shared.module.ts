import { Global, Module } from '@nestjs/common';
import { CaslAbilityFactory } from '@common/helpers/caslAbilityFactory';
import { DepartmentModule } from '@modules/department/department.module';
import { SequelizeModule } from '@nestjs/sequelize';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';

@Global()
@Module({
  imports: [
    SequelizeModule.forFeature([ObjectiveToDepartment, ObjectiveToDivision]),
    DepartmentModule,
  ],
  providers: [CaslAbilityFactory],
  exports: [CaslAbilityFactory],
})
export class SharedModule {}
