import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

import { BadRequestException, Injectable } from '@nestjs/common';
import { CrrDomainRepository } from './repositories/crr-domain.repository';
import { CrrSubcategoryRepository } from './repositories/crr-subcategory.repository';
import { CrrSubcategoryVersionRepository } from './repositories/crr-subcategory-version.repository';
import { getCrrHierarchyTreeDto } from './dto/crr.dto';
import { TCrrHierarchyTreeResponse } from '@common/types/crr.types';
import { toDomainTreeView } from '@common/mappers/crr.mapper';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { createReadStream } from 'fs';
import { FileService } from '@modules/file/file.service';
import * as path from 'path';
import { uploadCRRSubcategoryVersionViaCsvDto } from './dto/upload-crr-subcategory-version.dto';
import { User } from '@common/database/models/user.model';
import {
  buildErrorCsv,
  parseCsvToRows,
  validateCsvRows,
} from '@common/helpers/csv-validation';
import { ClassConstructor } from 'class-transformer';

@Injectable()
export class CrrService {
  constructor(
    private readonly crrDomainRepository: CrrDomainRepository,
    private readonly crrSubcategoryRepository: CrrSubcategoryRepository,
    private readonly crrSubcategoryVersionRepository: CrrSubcategoryVersionRepository,
    private readonly sequelize: Sequelize,
    private readonly appConfigService: AppConfigService,
    private readonly fileService: FileService,
    private logger: AppLogger,
  ) {}

  async getCrrHierarchyTree(
    dto: getCrrHierarchyTreeDto,
  ): Promise<TCrrHierarchyTreeResponse> {
    const domains = await this.crrDomainRepository.findAllWithHierarchy(dto);

    return {
      domains: toDomainTreeView(domains),
    } satisfies TCrrHierarchyTreeResponse;
  }

  async getImportTemplate() {
    if (this.appConfigService.appEnv === ENodeEnv.LOCAL) {
      const p = path.resolve(
        process.cwd(),
        'assets',
        'import-templates',
        'CRR_Subcategory_Version_Template.csv',
      );
      return createReadStream(p);
    }

    const fileKey = this.appConfigService.awsS3CrrImportTemplateFileName;
    const bucketName = this.appConfigService.awsS3BucketNameCrrImportTemplate;

    return await this.fileService.getFileFromS3(bucketName, fileKey);
  }

  async processUpload(
    file: Express.Multer.File,
    dto: ClassConstructor<uploadCRRSubcategoryVersionViaCsvDto>,
    user: User,
    //@TODO add valid interface to the response
  ): Promise<any> {
    // @TODO: Add user validation
    if (!file?.buffer) throw new BadRequestException('No file');
    const { records, headers } = parseCsvToRows(file.buffer);
    if (!records.length) throw new BadRequestException('Empty file');

    const validations = await validateCsvRows(records, dto);
    const invalid = validations.filter((v) => v.errors.length);
    if (invalid.length) {
      const csv = buildErrorCsv(validations, headers, 'errors');
      return {
        kind: 'csv-error' as const,
        filename: `crr-errors-${new Date().toISOString().slice(0, 10)}.csv`,
        csv,
      };
    }

    // validate version hash uniqueness

    // start import process in transaction
    //
    //

    return { success: true, uploaded: records.length };
  }
}
