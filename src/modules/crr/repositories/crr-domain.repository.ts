import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import { User } from '@common/database/models/user.model';
import { CrrGlSubhead } from '@common/database/models/crr-gl-subhead.model';
import { CrrGlSubheadVersionRow } from '@common/database/models/crr-gl-subhead-version-row.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';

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
              model: CrrGlSubhead,
              as: 'glSubheads',
              include: [
                {
                  model: CrrGlSubheadVersion,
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
                    {
                      model: CrrGlSubheadVersionRow,
                      as: 'versionRows',
                      required: false,
                      include: [
                        {
                          model: Division,
                          as: 'divisionRel',
                          attributes: ['id', 'shortName'],
                          required: false,
                        },
                        {
                          model: Department,
                          as: 'departmentRel',
                          attributes: ['id', 'shortName'],
                          required: false,
                        },
                      ],
                    },
                  ],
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
          { model: CrrGlSubhead, as: 'glSubheads' },
          'id',
          'ASC',
        ],
        [
          { model: CrrSubcategory, as: 'subcategories' },
          { model: CrrGlSubhead, as: 'glSubheads' },
          { model: CrrGlSubheadVersion, as: 'versions' },
          'versionNumber',
          'DESC',
        ],
        [
          { model: CrrSubcategory, as: 'subcategories' },
          { model: CrrGlSubhead, as: 'glSubheads' },
          { model: CrrGlSubheadVersion, as: 'versions' },
          { model: CrrGlSubheadVersionRow, as: 'versionRows' },
          'id',
          'ASC',
        ],
      ],
    });
  }
}
