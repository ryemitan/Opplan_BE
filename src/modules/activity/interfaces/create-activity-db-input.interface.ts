import { EActivityType } from '@common/enums/activity-type.enum';

export interface ICreateActivityDbInput {
  name: string;
  type: EActivityType;
  departmentIds: number[];
  divisionIds: number[];
}
