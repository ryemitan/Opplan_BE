import { ApiProperty } from '@nestjs/swagger';
import { Association } from '@modules/unit/enums/association.enum';
import { IDbUnit } from '@modules/unit/interfaces/db-unit.interface';

export class UnitEntity {
  id: number;
  shortName: string;
  fullName: string;
  association: AssociationEntity;
  headOfUnit: HeadOfUnitEntity | null;

  constructor(data: {
    id: number;
    shortName: string;
    fullName: string;
    association: AssociationEntity;
    headOfUnit: HeadOfUnitEntity;
  }) {
    this.id = data.id;
    this.shortName = data.shortName;
    this.fullName = data.fullName;
    this.association = data.association;
    this.headOfUnit = data.headOfUnit;
  }

  static fromDbUnit(dbUnit: IDbUnit): UnitEntity {
    const { id, fullName, shortName, headOfUnit, department, division } =
      dbUnit;

    const association: AssociationEntity = department
      ? new AssociationEntity({
          associationType: Association.Department,
          id: department.id,
          fullName: department.fullName,
          shortName: department.shortName,
        })
      : new AssociationEntity({
          associationType: Association.Division,
          id: division.id,
          fullName: division.fullName,
          shortName: division.shortName,
        });

    return new UnitEntity({
      id: id,
      shortName: shortName,
      fullName: fullName,
      association,
      headOfUnit: headOfUnit
        ? new HeadOfUnitEntity(
            headOfUnit.id,
            headOfUnit.firstName,
            headOfUnit.lastName,
          )
        : null,
    });
  }
}

export class AssociationEntity {
  id: number;
  shortName: string;
  fullName: string;
  @ApiProperty({ enum: Association })
  associationType: Association;

  constructor(data: {
    id: number;
    shortName: string;
    fullName: string;
    associationType: Association;
  }) {
    this.id = data.id;
    this.shortName = data.shortName;
    this.fullName = data.fullName;
    this.associationType = data.associationType;
  }
}

export class HeadOfUnitEntity {
  id: number;
  firstName: string;
  lastName: string;

  constructor(id: number, firstName: string, lastName: string) {
    this.id = id;
    this.firstName = firstName;
    this.lastName = lastName;
  }
}
