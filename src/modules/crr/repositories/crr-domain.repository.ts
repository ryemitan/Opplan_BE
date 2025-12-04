import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CrrSubcategoryVersion } from '@common/database/models/crr-subcategory-version.model';
import { User } from '@common/database/models/user.model';

@Injectable()
export class CrrDomainRepository extends PostgresAbstractRepository<CrrDomain> {
  constructor(
    @InjectModel(CrrDomain) private readonly crrDomainModel: typeof CrrDomain,
    private readonly sequelize: Sequelize,
  ) {
    super(crrDomainModel);
  }

  async findAllWithHierarchy({
    includeDeleted = false,
  }: {
    includeDeleted?: boolean;
  }) {
    return this.crrDomainModel.findAll({
      include: [
        {
          model: CrrSubcategory,
          as: 'subcategories',
          include: [
            {
              model: CrrSubcategoryVersion,
              as: 'versions',
              ...(includeDeleted ? {} : { where: { isDeleted: false } }),
              required: false,
              include: [
                {
                  model: User,
                  as: 'creator',
                  attributes: ['id', 'firstName', 'lastName', 'email'],
                  required: false,
                },
              ],
            },
          ],
        },
      ],
      order: [
        ['id', 'ASC'],
        [{ model: CrrSubcategory, as: 'subcategories' }, 'id', 'ASC'],
        [
          { model: CrrSubcategory, as: 'subcategories' },
          { model: CrrSubcategoryVersion, as: 'versions' },
          'id',
          'ASC',
        ],
      ],
    });
  }
}
