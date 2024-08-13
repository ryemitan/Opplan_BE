import { Transaction } from 'sequelize';
import { BadRequestException, Injectable } from '@nestjs/common';
import { UniqueShortNamesRepository } from '@modules/management-unit/repositories/unique-short-names.repository';
import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';

@Injectable()
export class ManagementUnitService {
  constructor(
    private readonly uniqueShortNamesRepository: UniqueShortNamesRepository,
  ) {}

  async findByShortName(shortName: string, transaction?: Transaction) {
    return this.uniqueShortNamesRepository.findByShortName(
      shortName,
      transaction,
    );
  }

  async checkIfShortNameAlreadyUsed(
    shortName: string,
    throwError = true,
    transaction?: Transaction,
  ) {
    const record = await this.findByShortName(shortName, transaction);

    if (record && throwError) {
      throw new BadRequestException(
        COMMON_ERROR_VOCABULARY.DUPLICATE_SHORT_NAME,
      );
    }
  }

  async saveShortName(shortName: string, transaction: Transaction) {
    console.log(1);
    await this.uniqueShortNamesRepository.create(
      {
        shortName,
      },
      transaction,
    );
    console.log(2);
  }

  async deleteByShortName(shortName: string, transaction: Transaction) {
    await this.uniqueShortNamesRepository.delete({
      where: {
        shortName,
      },
      transaction,
    });
  }
}
