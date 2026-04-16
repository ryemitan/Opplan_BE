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
import {
  TChangeSubsidiaryRoleAssignment,
  TSubsidiaryResponse,
} from './subsidiary.types';

export type TChangeRoleAssignmentRequest = {
  roles: TChangeClusterRoleAssignment &
    TChangeDepartmentRoleAssignment &
    TChangeDivisionRoleAssignment &
    TChangeSubsidiaryRoleAssignment;
  entityType: EUserAssignment;
  entity:
    | TDivisionResponse
    | TDepartmentResponse
    | TClusterResponse
    | TSubsidiaryResponse;
  transaction?: Transaction;
};

export type TCreatedResponse = {
  id: number;
};

export type TProcessUploadOk = {
  result: 'ok';
  inserted: number;
};

export type TProcessUploadCsvError = {
  result: 'csv-error';
  filename: string;
  csv: string;
};

export type TProcessUploadXlsxError = {
  result: 'xlsx-error';
  filename: string;
  xlsx: Buffer;
};
