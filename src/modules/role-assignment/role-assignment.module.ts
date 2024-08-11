import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { RoleAssignmentRepository } from '@modules/role-assignment/role-assignment.repository';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

@Module({
  imports: [SequelizeModule.forFeature([RoleAssignment])],
  providers: [RoleAssignmentRepository],
  exports: [RoleAssignmentRepository],
})
export class RoleAssignmentModule {}
