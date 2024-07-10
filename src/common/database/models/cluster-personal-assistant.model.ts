import { Column, ForeignKey, Model, Table } from 'sequelize-typescript';
import { Cluster } from '@common/database/models/cluster.model';
import { User } from '@common/database/models/user.model';

@Table({ tableName: 'cluster_personal_assistant' })
export class ClusterPersonalAssistant extends Model {
  @ForeignKey(() => Cluster)
  @Column
  clusterId: number;

  @ForeignKey(() => User)
  @Column
  userId: number;
}
