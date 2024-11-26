import { EActivityType } from '@common/enums/activity-type.enum';

export interface IUpdateActivityDbInput {
  name: string;
  type: EActivityType;
  responsibleDivisionId?: number;
  responsibleDepartmentId?: number;
}
