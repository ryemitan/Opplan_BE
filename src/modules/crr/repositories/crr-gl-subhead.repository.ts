import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Transaction } from 'sequelize';
import { CrrGlSubhead } from '@common/database/models/crr-gl-subhead.model';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CrrDomain } from '@common/database/models/crr-domain.model';

@Injectable()
export class CrrGlSubheadRepository extends PostgresAbstractRepository<CrrGlSubhead> {
  constructor(
    @InjectModel(CrrGlSubhead)
    private readonly crrGlSubheadModel: typeof CrrGlSubhead,
    private readonly sequelize: Sequelize,
  ) {
    super(crrGlSubheadModel);
  }

  async lockForUpdate(subcategoryId: number, t?: Transaction): Promise<void> {
    await this.sequelize.query(
      `SELECT id FROM crr_gl_subhead WHERE id = :id FOR UPDATE`,
      { replacements: { id: subcategoryId }, transaction: t },
    );
  }

  async findWithHierarchy(id: number): Promise<CrrGlSubhead | null> {
    return this.findOne(id, undefined, [
      {
        model: CrrSubcategory,
        as: 'subcategory',
        required: true,
        include: [
          {
            model: CrrDomain,
            as: 'domain',
            required: true,
          },
        ],
      },
    ]);
  }
}
