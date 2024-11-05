import { EActivityType } from '@common/enums/activity-type.enum';

export interface IActivityEntity {
  type: EActivityType | 'STEP';
  item: { id: number };
  children: IActivityEntity[];
}
