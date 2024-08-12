import { BadRequestException, Injectable } from '@nestjs/common';
import { Op, Transaction } from 'sequelize';
import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { DepartmentRepository } from '@modules/department/department.repository';
import { DivisionRepository } from '@modules/division/division.repository';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { UnitRepository } from '@modules/unit/repositories/unit.repository';

@Injectable()
export class ManagementUnitHelper {
  constructor() {}

  async checkIfShortNameAlreadyUsed(
    shortName: string,
    repository:
      | DepartmentRepository
      | DivisionRepository
      | ClusterRepository
      | UnitRepository,
    id?: number,
    transaction?: Transaction,
  ): Promise<void> {
    const where: {
      shortName: string;
      id?: object;
    } = {
      shortName,
    };

    if (id) {
      where.id = {
        [Op.ne]: id,
      };
    }

    const entityWithThisName = await repository.findOneWithConditions(
      transaction,
      where,
    );

    if (entityWithThisName) {
      throw new BadRequestException(
        COMMON_ERROR_VOCABULARY.DUPLICATE_SHORT_NAME,
      );
    }
  }
}
