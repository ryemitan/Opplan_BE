import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { AssessmentLevel } from '@common/database/models/assessment-level.model';
import {
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';

@Injectable()
export class AssessmentLevelRepository extends PostgresAbstractRepository<AssessmentLevel> {
  constructor(
    @InjectModel(AssessmentLevel)
    private readonly assessmentLevel: typeof AssessmentLevel,
  ) {
    super(assessmentLevel);
  }

  async findAllByType(
    type: EAssessmentLevelType,
    transaction?: Transaction,
  ): Promise<IPaginationOutput<AssessmentLevel>> {
    return this.assessmentLevel.findAndCountAll({
      where: {
        type,
      },
      transaction,
    });
  }

  async findOneByTypeAndTitle(
    type: EAssessmentLevelType,
    title: EAssessmentLevelOP,
    transaction?: Transaction,
  ): Promise<AssessmentLevel> {
    return this.assessmentLevel.findOne({
      where: {
        type,
        title,
      },
      transaction,
    });
  }
}
