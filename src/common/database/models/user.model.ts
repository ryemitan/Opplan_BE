import { UserRole } from '@common/database/models/user-role.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  BelongsToMany,
  Column,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Cluster } from '@common/database/models/cluster.model';
import { ClusterPersonalAssistant } from '@common/database/models/cluster-personal-assistant.model';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';

@Table({ tableName: 'user' })
export class User extends Model {
  @Column({ allowNull: false })
  firstName: string;

  @Column({ allowNull: false })
  lastName: string;

  @Column({ allowNull: false, unique: true })
  email: string;

  @Column({ allowNull: false, unique: true })
  employeeId: string;

  @Column({ allowNull: false })
  assignment: EUserAssignment;

  @HasMany(() => UserRole)
  roles: UserRole[];

  @BelongsToMany(() => Cluster, () => ClusterPersonalAssistant)
  personalAssistantForClusters: Cluster[];

  @BelongsToMany(() => Cluster, () => ClusterSpecialAssistant)
  specialAssistantForClusters: Cluster[];

  @BelongsToMany(() => Cluster, () => ClusterDelegatedAuthority)
  delegatedAuthorityForCluster: Cluster[];
}
