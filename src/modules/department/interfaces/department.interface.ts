import { EDepartmentType } from '@common/enums/department';
import { Transaction } from 'sequelize';
import { ObjectiveParentMapDto } from '../dto/department.dto';

export interface IManipulateDepartmentRequest {
  type?: EDepartmentType;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  divisionId?: number;
  headOfDepartmentOrManagementUnitId?: number;
  personalAssistant?: number[];
  canHasAnOpPlan?: boolean;
  officeManager?: number[];
  objectivesMap?: ObjectiveParentMapDto[];
  workProgramIds?: number[];
}
export interface IFindAndCountAllDepartmentsOptions {
  page?: number;
  limit?: number;
  transaction?: Transaction;
  search?: string;
  idsArr?: number[];
  divisionId?: number;
  tierId?: number;
  canGetAllDepartments?: boolean;
  clusters?: number[];
  divisions?: number[];
  canHasAnOpPlan?: boolean;
  excludeRelations?: boolean;
  /** AOP-4875: opt archived (converted) rows back into the list (admin screens). */
  includeArchived?: boolean;
}
