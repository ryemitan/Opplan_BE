export class CreateObjectiveTier175Dto {
  name: string;
  divisionId: number;
  parentIds: number[];

  constructor(name: string, divisionId: number, parentIds: number[]) {
    this.name = name;
    this.divisionId = divisionId;
    this.parentIds = parentIds;
  }
}
