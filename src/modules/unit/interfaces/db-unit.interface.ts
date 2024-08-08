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
