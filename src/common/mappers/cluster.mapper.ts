import { Cluster } from '@common/database/models/cluster.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { User } from '@common/database/models/user.model';
import {
  TClusterReportingToSummary,
  TClusterResponse,
} from '@common/types/cluster.types';
import { RoleAssignment } from '@common/database/models/role-assignment.model';

function mapReportingTo(cluster: Cluster): TClusterReportingToSummary {
  const parent = cluster.reportingTo;
  if (!parent) {
    return null;
  }
  return {
    id: parent.id,
    shortName: parent.shortName,
    fullName: parent.fullName,
  };
}

export const clusterMapper = (clusters: Cluster[]): TClusterResponse[] => {
  if (!clusters.length) {
    return [];
  }

  return clusters.map((cluster) => {
    const plain = cluster.get({ plain: true }) as Cluster & {
      roleAssignments?: RoleAssignment[];
      reportingTo?: Cluster;
    };
    const {
      roleAssignments = [],
      reportingTo: _reportingTo,
      ...clusterRest
    } = plain;
    const reportingTo = mapReportingTo(cluster);
    const isPresidentialCluster = clusterRest.reportingToClusterId == null;

    const personalAssistant: User[] = [];
    const specialAssistant: User[] = [];
    const delegatedAuthority: User[] = [];
    const officeManager: User[] = [];
    const executive = {};

    if (!roleAssignments.length) {
      return {
        ...clusterRest,
        personalAssistant,
        specialAssistant,
        delegatedAuthority,
        officeManager,
        executive: null,
        reportingTo,
        isPresidentialCluster,
      };
    }

    roleAssignments.forEach((roleAssignment: RoleAssignment) => {
      if (!roleAssignment.userRole) {
        return;
      }
      const { user } = roleAssignment.userRole;

      if (user) {
        switch (roleAssignment.userRole.role) {
          case ERole.PERSONAL_ASSISTANT:
            personalAssistant.push(user);
            break;
          case ERole.SPECIAL_ASSISTANT:
            specialAssistant.push(user);
            break;
          case ERole.DELEGATED_AUTHORITY:
            delegatedAuthority.push(user);
            break;
          case ERole.OFFICE_MANAGER:
            officeManager.push(user);
            break;
          case ERole.EXECUTIVE:
            Object.assign(executive, user);
            break;
          default:
            break;
        }
      }
    });

    return {
      ...clusterRest,
      personalAssistant,
      specialAssistant,
      delegatedAuthority,
      officeManager,
      executive: Object.keys(executive).length ? executive : null,
      reportingTo,
      isPresidentialCluster,
    };
  }) as unknown as TClusterResponse[];
};
