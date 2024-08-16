export class CreateObjectiveTier2Dto {
  name: string;
  departmentIds: number[];

  constructor(name: string, departmentIds: number[]) {
    this.name = name;
    this.departmentIds = departmentIds;
  }
}
