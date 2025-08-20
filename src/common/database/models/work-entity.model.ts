import {
  BelongsTo,
  BelongsToMany,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Scopes,
  Table,
} from 'sequelize-typescript';
import { EActivityType } from '@common/enums/activity-type.enum';
import { Department } from '@common/database/models/department.model';
import { ActivityToDepartment } from '@common/database/models/activities-to-departments.model';
import { Division } from '@common/database/models/division.model';
import { ActivityToDivision } from '@common/database/models/activities-to-divisions.model';
import { InferAttributes, InferCreationAttributes, Sequelize } from 'sequelize';
import { ActivitiesToOperationPlans } from '@common/database/models/activities-to-operation-plans.model';
import { WorkEntityType } from './work-entity-type.model';

// @TODO: Check if needed.
// @Scopes(() => ({
//   roots: { where: Sequelize.literal(`nlevel("work_entity"."path") = 1`) },
// }))
// call with WorkEntity.scope('roots').findAll() to find all roots

@Table({ tableName: 'work_entity' })
export class WorkEntity extends Model<
  InferAttributes<WorkEntity>,
  InferCreationAttributes<WorkEntity>
> {
  @ForeignKey(() => WorkEntityType)
  @Column({ type: DataType.INTEGER, allowNull: false })
  typeId: number;

  @Column({
    field: 'path',
    type: DataType.STRING,
    allowNull: false,
  })
  path: string;

  @Column({
    field: 'name',
    type: DataType.STRING,
    allowNull: false,
  })
  name: string;

  @BelongsTo(() => WorkEntityType, 'typeId')
  type!: WorkEntityType;


  // static subtreeOf(id: number) {
  //   // all descendants + the node itself
  //   return {
  //     where: Sequelize.literal(`
  //       "work_entity"."path" <@ (SELECT path FROM work_entity WHERE id = ${id})
  //     `),
  //     order: [['path', 'ASC']],
  //   };
  // }

  // static ancestorsOf(id: number) {
  //   return {
  //     where: Sequelize.literal(`
  //       "work_entity"."path" @> (SELECT path FROM work_entity WHERE id = ${id})
  //     `),
  //     order: [Sequelize.literal('nlevel(path) ASC')],
  //   };
  // }


  // @ TODO: Handle relations with deps/divs

  // @ForeignKey(() => Division)
  // @Column({ allowNull: true })
  // responsibleDivisionId?: number;

  // @ForeignKey(() => Department)
  // @Column({ allowNull: true })
  // responsibleDepartmentId?: number;

  // @BelongsTo(() => Division)
  // responsibleDivision: Division;

  // @BelongsTo(() => Department)
  // responsibleDepartment: Department;

  // @BelongsToMany(() => Department, () => ActivityToDepartment)
  // responsibleDepartments: Department[];

  // @BelongsToMany(() => Division, () => ActivityToDivision)
  // responsibleDivisions: Division[];

  // @HasMany(() => ActivitiesToOperationPlans)
  // activitiesToOperationPlans: ActivitiesToOperationPlans[];
}
