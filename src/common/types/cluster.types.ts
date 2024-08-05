import { Cluster } from '@common/database/models/cluster.model';
import { User } from '@common/database/models/user.model';
import { IChangeClusterRoleAssignment } from '@common/interfaces/cluster.interface';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export type TClusterResponse = Omit<Cluster, 'roleAssignments'> & {
  personalAssistant: User[] | [];
  specialAssistant: User[] | [];
  delegatedAuthority: User[] | [];
  officeManager: User[] | [];
  executive: User | null;
};

export type TChangeClusterRoleAssignment = {
  [EUserAssignment.CLUSTER]: IChangeClusterRoleAssignment;
};
