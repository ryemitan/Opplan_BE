import { Transaction } from 'sequelize';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import {
  TChangeClusterRoleAssignment,
  TClusterResponse,
} from '@common/types/cluster.types';
import {
  TChangeDepartmentRoleAssignment,
  TDepartmentResponse,
} from '@common/types/department.types';
import {
  TChangeDivisionRoleAssignment,
  TDivisionResponse,
} from '@common/types/division.types';

export type TChangeRoleAssignmentRequest = {
  roles: TChangeClusterRoleAssignment &
    TChangeDepartmentRoleAssignment &
    TChangeDivisionRoleAssignment;
  entityType: EUserAssignment;
  entity: TDivisionResponse | TDepartmentResponse | TClusterResponse;
  transaction?: Transaction;
};
