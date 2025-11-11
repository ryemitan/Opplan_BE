export class CreateObjectiveTier2Dto {
  name: string;
  departmentId: number;
  parentIds: number[];

  constructor(name: string, departmentId: number, parentIds: number[]) {
    this.name = name;
    this.departmentId = departmentId;
    this.parentIds = parentIds;
  }
}
