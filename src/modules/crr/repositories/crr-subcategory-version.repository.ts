import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrSubcategoryVersion } from '@common/database/models/crr-subcategory-version.model';

@Injectable()
export class CrrSubcategoryVersionRepository extends PostgresAbstractRepository<CrrSubcategoryVersion> {
  constructor(
    @InjectModel(CrrSubcategoryVersion)
    private readonly crrSubcategoryVersionModel: typeof CrrSubcategoryVersion,
    private readonly sequelize: Sequelize,
  ) {
    super(crrSubcategoryVersionModel);
  }
}
