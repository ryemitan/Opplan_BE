import { BelongsToMany, Column, Model, Table } from 'sequelize-typescript';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterPersonalAssistant } from '@common/database/models/cluster-personal-assistant.model';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';

@Table({ tableName: 'user' })
export class User extends Model {
  @Column
  firstName: string;

  @Column
  lastName: string;

  @Column({ allowNull: false })
  email: string;

  @Column({ defaultValue: true })
  isActive: boolean;

  @BelongsToMany(() => Cluster, () => ClusterPersonalAssistant)
  personalAssistantForClusters: Cluster[];

  @BelongsToMany(() => Cluster, () => ClusterSpecialAssistant)
  specialAssistantForClusters: Cluster[];

  @BelongsToMany(() => Cluster, () => ClusterDelegatedAuthority)
  delegatedAuthorityForCluster: Cluster[];
}
