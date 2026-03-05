import { PaginationDto } from '@common/validation/common.dto';

export interface IDbUnit {
  id: number;
  shortName: string;
  fullName: string;
  createdAt: Date;
  updatedAt: Date;
  division: IDbUnitAssociation | null;
  department: IDbUnitAssociation | null;
  headOfUnit: IDbUnitHead | null;
}

export interface IDbUnitAssociation {
  id: number;
  shortName: string;
  fullName: string;
}

export interface IDbUnitHead {
  id: number;
  firstName: string;
  lastName: string;
}

export interface IFindManyDbUnitsOptions {
  pagination: PaginationDto;
  search?: string;
  departments?: number[];
  divisions?: number[];
}
