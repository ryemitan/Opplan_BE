import { EActivityType } from '@common/enums/activity-type.enum';

export interface IUpdateActivityDbInput {
  name: string;
  type: EActivityType;
  departmentIds: number[];
  divisionIds: number[];
}
