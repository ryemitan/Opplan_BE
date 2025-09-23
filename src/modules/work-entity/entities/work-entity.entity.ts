import { EWorkEntityTypeId } from '@common/enums/work-entity.enum';
import { TWorkEntityTypeName } from '@common/types/work-entity.types';
import {
  TResponsibleDepartmentLite,
  TResponsibleDivisionLite,
} from '../interfaces/work-entity-repository.interface';

export class WorkEntityEntity {
  id: number;
  name: string;
  typeId: EWorkEntityTypeId;
  type: TWorkEntityTypeName;
  children: WorkEntityEntity[];
  responsibleDivision?: TResponsibleDivisionLite | null;
  responsibleDepartment?: TResponsibleDepartmentLite | null;
  createdAt: Date;
}
