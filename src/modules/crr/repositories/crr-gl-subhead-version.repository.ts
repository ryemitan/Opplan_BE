import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import { Op, Transaction } from 'sequelize';
import { HASH_VERSION } from '../dto/hash';

@Injectable()
export class CrrGlSubheadVersionRepository extends PostgresAbstractRepository<CrrGlSubheadVersion> {
  constructor(
    @InjectModel(CrrGlSubheadVersion)
    private readonly crrGlSubheadVersionModel: typeof CrrGlSubheadVersion,
    private readonly sequelize: Sequelize,
  ) {
    super(crrGlSubheadVersionModel);
  }

  async getMaxVersionNumber(
    glSubheadId: number,
    t?: Transaction,
  ): Promise<number> {
    return await this.crrGlSubheadVersionModel.max('versionNumber', {
      where: { glSubheadId },
      transaction: t,
    });
  }

  async getMaxUploadBatchId(
    glSubheadId: number,
    t?: Transaction,
  ): Promise<number> {
    return await this.crrGlSubheadVersionModel.max('uploadBatchId', {
      where: { glSubheadId },
      transaction: t,
    });
  }

  async findExistingHashes(
    glSubheadId: number,
    hashes: string[],
    t?: Transaction,
  ): Promise<Pick<CrrGlSubheadVersion, 'hash'>[]> {
    return await this.crrGlSubheadVersionModel.findAll({
      attributes: ['hash'],
      where: {
        glSubheadId,
        hashVersion: HASH_VERSION,
        isDeleted: false,
        hash: { [Op.in]: hashes },
      },
      transaction: t,
      raw: true,
    });
  }

  async softDeleteById(id: number, t?: Transaction): Promise<number> {
    const [affectedCount] = await this.crrGlSubheadVersionModel.update(
      { isDeleted: true },
      { where: { id }, transaction: t },
    );
    return affectedCount;
  }
}
