export class CreateObjectiveTier175Dto {
  name: string;
  divisionIds: number[];

  constructor(name: string, divisionIds: number[]) {
    this.name = name;
    this.divisionIds = divisionIds;
  }
}
