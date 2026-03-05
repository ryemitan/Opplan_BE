export interface IUpdateDbUnitInput {
  shortName: string;
  fullName: string;
  divisionId?: number;
  departmentId?: number;
  headOfUnitId?: number | null;
}
