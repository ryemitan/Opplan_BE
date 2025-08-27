import { EWorkEntityType } from '@common/enums/work-entity.enum';

export interface IDbRowWorkEntity {
  id: number;
  typeId: EWorkEntityType;
  path: string;
  name: string;
  responsibleDivisionId: number | null;
  responsibleDepartmentId: number | null;
}

export interface ICreateWorkEntity extends IDbRowWorkEntity {
  children: IDbRowWorkEntity[];
  parentId: number | null;
}

export function mapWorkEntityDbRow(
  row: IDbRowWorkEntity,
  parentId: number | null,
  children: IDbRowWorkEntity[] = [],
): ICreateWorkEntity {
  return {
    ...row,
    parentId,
    children,
  };
}
