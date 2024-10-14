import {
  BelongsTo,
  BelongsToMany,
  Column,
  ForeignKey,
  HasMany,
  HasOne,
  Model,
  Table,
} from 'sequelize-typescript';
import { EActivityType } from '@common/enums/activity-type.enum';
import { Department } from '@common/database/models/department.model';
import { ActivityToDepartment } from '@common/database/models/activities-to-departments.model';
import { Division } from '@common/database/models/division.model';
import { ActivityToDivision } from '@common/database/models/activities-to-divisions.model';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';

@Table({ tableName: 'activity' })
export class Activity extends Model<
  InferAttributes<Activity>,
  InferCreationAttributes<Activity>
> {
  @Column({ unique: true })
  name: string;

  @Column
  type: EActivityType;

  @BelongsToMany(() => Department, () => ActivityToDepartment)
  responsibleDepartments: Department[];

  @BelongsToMany(() => Division, () => ActivityToDivision)
  responsibleDivisions: Division[];

  @ForeignKey(() => Activity)
  @Column({ allowNull: true })
  parentId?: number;

  @BelongsTo(() => Activity, { foreignKey: 'parentId', as: 'parent' })
  parent?: Activity;

  @HasOne(() => Activity, { foreignKey: 'parentId', as: 'child' })
  child?: Activity;

  @HasMany(() => ActivitiesToOperationPlans)
  activitiesToOperationPlans: ActivitiesToOperationPlans[];
}
