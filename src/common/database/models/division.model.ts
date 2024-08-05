import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import {
  BelongsTo,
  BelongsToMany,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { User } from '@common/database/models/user.model';
import { Cluster } from '@common/database/models/cluster.model';
import { DivisionPersonalAssistant } from '@common/database/models/division-personal-assistant.model';
import { Department } from '@common/database/models/department.model';
import { DivisionOfficeManager } from '@common/database/models/division-office-manager.model';

@Table({ tableName: 'division' })
export class Division extends Model {
  @Column({ allowNull: true })
  shortName: string;

  @Column({ allowNull: true })
  fullName: string;

  @ForeignKey(() => Cluster)
  @Column({ allowNull: true })
  clusterId: number;

  @ForeignKey(() => User)
  @Column({ allowNull: true })
  managingDirectorId: number;

  @Column({ allowNull: false, defaultValue: true })
  hasAnOpPlan: boolean;

  @BelongsTo(() => Cluster)
  cluster: Cluster;

  @BelongsTo(() => User)
  managingDirector: User;

  @BelongsToMany(() => User, () => DivisionPersonalAssistant)
  personalAssistant: User[];

  @BelongsToMany(() => User, () => DivisionOfficeManager)
  divisionOfficeManager: User[];

  @HasMany(() => Department)
  departments: Department[];

  @HasMany(() => OperationalPlanReview, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EOperationPlanEntityType.DIVISION,
    },
  })
  operationalPlanReviews: OperationalPlanReview[];
}
