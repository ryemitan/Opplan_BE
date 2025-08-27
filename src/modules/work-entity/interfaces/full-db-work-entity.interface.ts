import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { EWorkEntityType } from '@common/enums/work-entity.enum';

export interface IFullDbWorkEntity {
  id: number;
  typeId: EWorkEntityType;
  type: EWorkEntityType;
  name: string;
  parentId: number | null;
  depth: number;
  path: string;
  responsibleDepartment?: Pick<Department, 'id' | 'shortName' | 'hasAnOpPlan'>;
  responsibleDivision?: Pick<Division, 'id' | 'shortName' | 'hasAnOpPlan'>;

  // createdAt: Date;
  // updatedAt: Date;
  // activitiesToOperationPlans?: ActivitiesToOperationPlans[];
}
