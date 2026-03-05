import { EWorkEntityImportColumn } from '@common/enums/work-entity.enum';
import { TProcessUploadCsvError, TProcessUploadOk } from './common.types';
import { CreateWorkEntityDto } from '@modules/work-entity/dto/create-work-entity.dto';
import { RowValidation } from './csv.types';
import { UploadWorkEntitiesViaCsvDto } from '@modules/work-entity/dto/upload-work-entities.dto';

const WORK_ENTITY_TYPE_NAMES = [
  'INITIATIVE',
  'PROGRAMME',
  'PROJECT',
  'KEY-ACTIVITY',
] as const;
export type TWorkEntityTypeName = (typeof WORK_ENTITY_TYPE_NAMES)[number];

export type TWithParentId<T> = T & { parentId: number | null };
export type TWithDepth<T> = T & { depth: number | null };

export type TProcessUploadWorkEntityResult =
  | TProcessUploadOk
  | TProcessUploadCsvError;

export const WORK_ENTITY_IMPORT_HEADERS = [
  EWorkEntityImportColumn.INITIATIVE,
  EWorkEntityImportColumn.PROGRAMME,
  EWorkEntityImportColumn.PROJECT,
  EWorkEntityImportColumn.KEY_ACTIVITY,
] as const;

export type TWorkEntityInsertTask = {
  root: CreateWorkEntityDto;
  rows: RowValidation<UploadWorkEntitiesViaCsvDto>[];
};
