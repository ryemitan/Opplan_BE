import { ForeignKey, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { InferAttributes, InferCreationAttributes } from 'sequelize';
import { Objective } from './objective.model';

@Table({ tableName: 'objectives_edges' })
export class ObjectiveEdge extends Model<
  InferAttributes<ObjectiveEdge>,
  InferCreationAttributes<ObjectiveEdge>
> {
  @ForeignKey(() => Objective)
  @PrimaryKey
  parentId: number;

  @ForeignKey(() => Objective)
  @PrimaryKey
  childId: number;
}
