import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';

@Injectable()
export class RoleAssignmentRepository extends PostgresAbstractRepository<RoleAssignment> {
  constructor(
    @InjectModel(RoleAssignment)
    private readonly roleAssignmentModel: typeof RoleAssignment,
  ) {
    super(roleAssignmentModel);
  }
}
