import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrSubcategoryVersion } from '@common/database/models/crr-subcategory-version.model';
import { Op, Transaction } from 'sequelize';
import { HASH_VERSION } from '../dto/hash';

@Injectable()
export class CrrSubcategoryVersionRepository extends PostgresAbstractRepository<CrrSubcategoryVersion> {
  constructor(
    @InjectModel(CrrSubcategoryVersion)
    private readonly crrSubcategoryVersionModel: typeof CrrSubcategoryVersion,
    private readonly sequelize: Sequelize,
  ) {
    super(crrSubcategoryVersionModel);
  }

  async getMaxVersionNumber(
    subcategoryId: number,
    t?: Transaction,
  ): Promise<number> {
    return await this.crrSubcategoryVersionModel.max('versionNumber', {
      where: { subcategoryId },
      transaction: t,
    });
  }

  async getMaxUploadBatchId(
    subcategoryId: number,
    t?: Transaction,
  ): Promise<number> {
    return await this.crrSubcategoryVersionModel.max('uploadBatchId', {
      where: { subcategoryId },
      transaction: t,
    });
  }

  async findExistingHashes(
    subcategoryId: number,
    hashes: string[],
    t?: Transaction,
  ): Promise<Pick<CrrSubcategoryVersion, 'hash'>[]> {
    return await this.crrSubcategoryVersionModel.findAll({
      attributes: ['hash'],
      where: {
        subcategoryId,
        hashVersion: HASH_VERSION,
        isDeleted: false,
        hash: { [Op.in]: hashes },
      },
      transaction: t,
      raw: true,
    });
  }

  async softDeleteById(id: number, t?: Transaction): Promise<number> {
    const [affectedCount] = await this.crrSubcategoryVersionModel.update(
      { isDeleted: true },
      { where: { id }, transaction: t },
    );
    return affectedCount;
  }
}
