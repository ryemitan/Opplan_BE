import { EWorkEntityType } from '@common/enums/work-entity.enum';

export interface IWorkEntityMeta {
  id: number;
  typeId: EWorkEntityType;
  name: string;
  depth: number | null;
}
