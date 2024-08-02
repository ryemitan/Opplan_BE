import { JobTitle } from '@common/database/models/job-title.model';
import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { UserRole } from '@common/database/models/user-role.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  BelongsTo,
  BelongsToMany,
  Column,
  ForeignKey,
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

  @ForeignKey(() => JobTitle)
  @Column({ allowNull: false })
  jobTitleId: number;

  @BelongsToMany(() => Cluster, () => ClusterPersonalAssistant)
  personalAssistantForClusters: Cluster[];

  @BelongsToMany(() => Cluster, () => ClusterSpecialAssistant)
  specialAssistantForClusters: Cluster[];

  @BelongsToMany(() => Cluster, () => ClusterDelegatedAuthority)
  delegatedAuthorityForCluster: Cluster[];

  @BelongsTo(() => JobTitle)
  jobTitle: JobTitle;

  @HasMany(() => OperationalPlanReview, 'requesterId')
  requestedReviews: OperationalPlanReview[];
}
