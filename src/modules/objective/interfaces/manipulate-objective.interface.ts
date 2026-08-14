import { IPagination } from '@common/interfaces/pagination.interface';
import { EObjectiveAssignmentEntityType } from '@common/enums/objective-enum';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';

export interface ICreateObjectiveFromTier1Params {
  name: string;
  /**
   * The resolved objective tier id (AOP-6922). The create/update entry points
   * used to hardcode the legacy constant per method; they now receive whichever
   * managed tier the caller asked for, after its rung has been resolved.
   */
  tierId: number;
}

export interface IGetObjectiveByTier extends IPagination {
  entityId?: number;
  entityType?: EObjectiveAssignmentEntityType;
  search?: string;
  page?: number;
  limit?: number;
  excludeRetired?: boolean;
}

export interface ICreateObjectiveParams
  extends ICreateObjectiveFromTier1Params {
  divisionId?: number;
  departmentId?: number;
  parentIds?: number[];
}

export interface ICreateObjectiveFromTier2DivisionParams
  extends ICreateObjectiveFromTier1Params {
  divisionId: number;
  parentIds: number[];
}

export interface ICreateObjectiveFromTier2DepartmentParams
  extends ICreateObjectiveFromTier1Params {
  departmentId: number;
  parentIds: number[];
}

export interface ICreateObjectiveFromTier25Params
  extends ICreateObjectiveFromTier2DepartmentParams {
  name: string;
  departmentId: number;
  parentIds: number[];
}

export interface IUpdateObjectiveFromTier1Params
  extends ICreateObjectiveFromTier1Params {}

export interface IUpdateObjectiveFromTier2DivisionParams
  extends ICreateObjectiveFromTier2DivisionParams {}

export interface IUpdateObjectiveFromTier2DepartmentParams
  extends ICreateObjectiveFromTier2DepartmentParams {}

export interface IUpdateObjectiveFromTier25Params
  extends ICreateObjectiveFromTier25Params {}

export interface IUpdateObjectiveParams extends ICreateObjectiveParams {}

export interface IGetObjectiveEntitiesResult {
  count: number;
  divisions: Division[];
  departments: Department[];
}

export interface IGetObjectiveEntitiesParams extends IPagination {
  search?: string;
}
