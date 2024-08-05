import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Cluster } from '@common/database/models/cluster.model';
import { EDepartmentType } from '@common/enums/department';
import { Division } from '@common/database/models/division.model';

@Table({ tableName: 'department' })
export class Department extends Model {
  @Column({ allowNull: false, defaultValue: EDepartmentType.DEPARTMENT })
  type: EDepartmentType;

  @Column({ allowNull: false, unique: true })
  shortName: string;

  @Column({ allowNull: true })
  fullName: string;

  @ForeignKey(() => Cluster)
  @Column({ allowNull: true })
  clusterId: number;

  @ForeignKey(() => Division)
  @Column({ allowNull: true })
  divisionId: number;

  // @ForeignKey(() => User)
  // @Column({ allowNull: true })
  // headOfDepartmentOrManagementUnitId: number;

  @BelongsTo(() => Cluster)
  cluster: Cluster;

  @BelongsTo(() => Division)
  division: Division;

  // @BelongsTo(() => User)
  // headOfDepartmentOrManagementUnit: User;

  // @BelongsToMany(() => User, () => DepartmentPersonalAssistant)
  // personalAssistant: User[];

  // @BelongsToMany(() => User, () => DepartmentOfficeManager)
  // departmentOfficeManager: User[];

  @Column({ allowNull: false, defaultValue: true })
  hasAnOpPlan: boolean;

  @HasMany(() => OperationalPlanReview, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EOperationPlanEntityType.DEPARTMENT,
    },
  })
  operationalPlanReviews: OperationalPlanReview[];

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.DEPARTMENT,
    },
  })
  roleAssignments: RoleAssignment[];
}
