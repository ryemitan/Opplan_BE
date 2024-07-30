import { RoleAssignment } from '@common/database/models/role-assignment.model';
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
import { User } from '@common/database/models/user.model';
import { ClusterPersonalAssistant } from '@common/database/models/cluster-personal-assistant.model';
import { ClusterDelegatedAuthority } from '@common/database/models/cluster-delegated-authority.model';
import { ClusterSpecialAssistant } from '@common/database/models/cluster-special-assistant.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { ClusterOfficeManager } from '@common/database/models/cluster-office-manager.model';

@Table({ tableName: 'cluster' })
export class Cluster extends Model {
  @Column({ allowNull: true })
  shortName: string;

  @Column({ allowNull: true })
  fullName: string;

  @ForeignKey(() => User)
  @Column({ allowNull: true })
  executiveId: number;

  @BelongsTo(() => User)
  executive: User;

  @BelongsToMany(() => User, () => ClusterPersonalAssistant)
  personalAssistant: User[];

  @BelongsToMany(() => User, () => ClusterSpecialAssistant)
  specialAssistant: User[];

  @BelongsToMany(() => User, () => ClusterDelegatedAuthority)
  delegatedAuthority: User[];

  @BelongsToMany(() => User, () => ClusterOfficeManager)
  clusterOfficeManager: User[];

  @HasMany(() => Department)
  departments: Department[];

  @HasMany(() => Division)
  divisions: Division[];

  @HasMany(() => RoleAssignment, {
    foreignKey: 'entityId',
    constraints: false,
    scope: {
      entityType: EUserAssignment.CLUSTER,
    },
  })
  roleAssignments: RoleAssignment[];
}
