import {
  BelongsTo,
  BelongsToMany,
  Column,
  ForeignKey,
  HasMany,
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

  @ForeignKey(() => Division)
  @Column({ allowNull: true })
  responsibleDivisionId?: number;

  @ForeignKey(() => Department)
  @Column({ allowNull: true })
  responsibleDepartmentId?: number;

  @BelongsTo(() => Division)
  responsibleDivision: Division;

  @BelongsTo(() => Department)
  responsibleDepartment: Department;

  @BelongsToMany(() => Department, () => ActivityToDepartment)
  responsibleDepartments: Department[];

  @BelongsToMany(() => Division, () => ActivityToDivision)
  responsibleDivisions: Division[];

  @HasMany(() => ActivitiesToOperationPlans)
  activitiesToOperationPlans: ActivitiesToOperationPlans[];
}
