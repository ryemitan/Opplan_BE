import {
  Column,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from 'sequelize-typescript';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { Objective } from './objective.model';

@Table({ tableName: 'objectives_edges' })
export class ObjectiveEdge extends Model<
  InferAttributes<ObjectiveEdge>,
  InferCreationAttributes<ObjectiveEdge>
> {
  @ForeignKey(() => Objective)
  @PrimaryKey
  @Column
  parentId: number;

  @ForeignKey(() => Objective)
  @PrimaryKey
  @Column
  childId: number;
}
