import { Cluster } from '@common/database/models/cluster.model';
import { User } from '@common/database/models/user.model';
import { IChangeClusterRoleAssignment } from '@common/interfaces/cluster.interface';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';

export type TClusterReportingToSummary = {
  id: number;
  shortName: string;
  fullName: string;
} | null;

export type TClusterResponse = Omit<
  Cluster,
  'roleAssignments' | 'reportingTo' | 'childClusters'
> & {
  personalAssistant: User[] | [];
  specialAssistant: User[] | [];
  delegatedAuthority: User[] | [];
  officeManager: User[] | [];
  executive: User | null;
  reportingTo: TClusterReportingToSummary;
  isPresidentialCluster: boolean;
};

export type TChangeClusterRoleAssignment = {
  [EUserAssignment.CLUSTER]: IChangeClusterRoleAssignment;
};

export type TClusterReportingToOption = {
  id: number;
  shortName: string;
  fullName: string;
};

export type TReportingToValidationResult =
  | { isValid: true }
  | { isValid: false; errorCode: number; message: string };
