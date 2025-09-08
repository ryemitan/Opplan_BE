import { TWithParentId } from '@common/types/work-entity.types';
import { IWorkEntityRowBase } from './work-entity-repository.interface';

export type TWorkEntityNode = TWithParentId<IWorkEntityRowBase> & {
  children: IWorkEntityRowBase[];
};

export function toWorkEntityNode(
  row: TWithParentId<IWorkEntityRowBase>,
  children: IWorkEntityRowBase[] = [],
): TWorkEntityNode {
  return {
    ...row,
    children,
  };
}

export type TOpRef = { id: string; title: string | null };

export type TPermissionScope = {
  all: boolean;
  divisions: Set<number>;
  departments: Set<number>;
};
