import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Cluster } from '@common/database/models/cluster.model';
import { User } from '@common/database/models/user.model';

@Table({ tableName: 'cluster_special_assistant' })
export class ClusterSpecialAssistant extends Model {
  @ForeignKey(() => Cluster)
  @Column
  clusterId: number;

  @ForeignKey(() => User)
  @Column
  userId: number;
}
