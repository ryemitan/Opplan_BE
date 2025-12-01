import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CrrDomainRepository } from './repositories/crr-domain.repository';
import { CrrSubcategoryRepository } from './repositories/crr-subcategory.repository';
import { CrrSubcategoryVersionRepository } from './repositories/crr-subcategory-version.repository';
import { getCrrHierarchyTreeDto } from './dto/crr.dto';
import { TCrrHierarchyTreeResponse } from '@common/types/crr.types';
import { toDomainTreeView } from '@common/mappers/crr.mapper';

@Injectable()
export class CrrService {
  constructor(
    private readonly crrDomainRepository: CrrDomainRepository,
    private readonly crrSubcategoryRepository: CrrSubcategoryRepository,
    private readonly crrSubcategoryVersionRepository: CrrSubcategoryVersionRepository,
    private readonly sequelize: Sequelize,
  ) {}

  async getCrrHierarchyTree(
    dto: getCrrHierarchyTreeDto,
  ): Promise<TCrrHierarchyTreeResponse> {
    const domains = await this.crrDomainRepository.findAllWithHierarchy(dto);

    return {
      domains: toDomainTreeView(domains),
    } satisfies TCrrHierarchyTreeResponse;
  }
}
