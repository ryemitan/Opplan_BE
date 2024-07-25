import { EDepartmentType } from '@common/enums/department';

export interface IManipulateDepartmentRequest {
  type?: EDepartmentType;
  shortName?: string;
  fullName?: string;
  clusterId?: number;
  divisionId?: number;
  headOfDepartmentOrManagementUnitId?: number;
  personalAssistant?: number[];
  hasAnOpPlan?: boolean;
  officeManager?: number[];
}
