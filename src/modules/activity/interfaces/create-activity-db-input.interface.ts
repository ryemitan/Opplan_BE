import { EActivityType } from '@common/enums/activity-type.enum';

export interface ICreateActivityDbInput {
  name: string;
  type: EActivityType;
  responsibleDivisionId?: number;
  responsibleDepartmentId?: number;
}
