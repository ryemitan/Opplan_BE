import { Injectable, NotFoundException } from '@nestjs/common';
import { Transaction } from 'sequelize';
import { TargetTypeRepository } from '@modules/target-type/target-type.repository';
import { TargetType } from '@common/database/models/target-type.model';
import { TARGET_TYPE_ERROR_VOCABULARY } from '@common/error-vocabularies/target-type.error.vocabulary';
import { PaginationDto } from '@common/validation/common.dto';

@Injectable()
export class TargetTypeService {
  constructor(private readonly targetTypeRepository: TargetTypeRepository) {}

  async findAll(
    paginationDto: PaginationDto,
  ): Promise<{ rows: TargetType[]; count: number }> {
    return this.targetTypeRepository.findAndCountAllTargetTypes(paginationDto);
  }

  async findById(
    id: number,
    throwError = true,
    transaction?: Transaction,
  ): Promise<TargetType> {
    const targetType = await this.targetTypeRepository.findOne(id, transaction);

    if (!targetType && throwError) {
      throw new NotFoundException(TARGET_TYPE_ERROR_VOCABULARY.NOT_FOUND);
    }

    return targetType;
  }
}
