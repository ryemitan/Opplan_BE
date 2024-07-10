import { BelongsToMany, Column, Model, Table } from 'sequelize-typescript';
import { User } from '@common/database/models/user.model';
import { ClusterPersonalAssistant } from '@common/database/models/cluster-personal-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';

@Table({ tableName: 'cluster' })
export class Cluster extends Model {
  @Column({ allowNull: true })
  shortName: string;

  @Column({ allowNull: true })
  fullName: boolean;

  @Column({ allowNull: true })
  executive: number;

  @BelongsToMany(() => User, () => ClusterPersonalAssistant)
  personalAssistant: User[];

  @BelongsToMany(() => User, () => ClusterSpecialAssistant)
  specialAssistant: User[];

  @BelongsToMany(() => User, () => ClusterDelegatedAuthority)
  delegatedAuthority: User[];
}
