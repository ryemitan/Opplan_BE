import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';

@Injectable()
export class CrrSubcategoryRepository extends PostgresAbstractRepository<CrrSubcategory> {
  constructor(
    @InjectModel(CrrSubcategory)
    private readonly crrSubcategoryModel: typeof CrrSubcategory,
    private readonly sequelize: Sequelize,
  ) {
    super(crrSubcategoryModel);
  }
}
