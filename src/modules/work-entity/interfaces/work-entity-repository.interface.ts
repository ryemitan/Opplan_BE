import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { WorkEntitiesToOperationPlans } from '@common/database/models/work-entities-to-operation-plans.model';
import { EWorkEntityTypeId } from '@common/enums/work-entity.enum';
import {
  TWithDepth,
  TWithParentId,
  TWorkEntityTypeName,
} from '@common/types/work-entity.types';

export interface IWorkEntityRowBase {
  id: number;
  typeId: EWorkEntityTypeId;
  path: string;
  name: string;
  responsibleDivisionId: number | null;
  responsibleDepartmentId: number | null;
}

export type TWorkEntityMinimalRow = Pick<
  IWorkEntityRowBase,
  'id' | 'typeId' | 'name'
>;

export type TWorkEntityMetaRow = TWithDepth<
  Pick<IWorkEntityRowBase, 'id' | 'typeId' | 'name'>
>;

export type TResponsibleDivisionLite = Pick<
  Division,
  'id' | 'shortName' | 'hasAnOpPlan'
>;
export type TResponsibleDepartmentLite = Pick<
  Department,
  'id' | 'shortName' | 'hasAnOpPlan'
>;

export type TWorkEntityFullRow = TWithParentId<IWorkEntityRowBase> &
  TWithDepth<{
    type: TWorkEntityTypeName;
    responsibleDivision?: TResponsibleDivisionLite | null;
    responsibleDepartment?: TResponsibleDepartmentLite | null;
    workEntitiesToOperationPlans?: WorkEntitiesToOperationPlans | null;
    createdAt: Date;
  }>;
