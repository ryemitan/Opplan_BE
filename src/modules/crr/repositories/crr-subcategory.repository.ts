import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { Transaction } from 'sequelize';

@Injectable()
export class CrrSubcategoryRepository extends PostgresAbstractRepository<CrrSubcategory> {
  constructor(
    @InjectModel(CrrSubcategory)
    private readonly crrSubcategoryModel: typeof CrrSubcategory,
    private readonly sequelize: Sequelize,
  ) {
    super(crrSubcategoryModel);
  }

  async lockForUpdate(subcategoryId: number, t?: Transaction): Promise<void> {
    await this.sequelize.query(
      `SELECT id FROM crr_subcategory WHERE id = :id FOR UPDATE`,
      { replacements: { id: subcategoryId }, transaction: t },
    );
  }
}
