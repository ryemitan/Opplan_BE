import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { CrrDomainRepository } from './repositories/crr-domain.repository';
import { CrrSubcategoryRepository } from './repositories/crr-subcategory.repository';
import { CrrGlSubheadVersionRepository } from './repositories/crr-gl-subhead-version.repository';
import {
  downloadCrrGlSubheadVersionDto,
  getCrrHierarchyTreeDto,
} from './dto/crr.dto';
import {
  GL_SUBHEAD_VERSION_CSV_COLUMNS,
  TCrrHierarchyTreeResponse,
  TProcessUploadResult,
} from '@common/types/crr.types';
import {
  toCsvRowFromVersion,
  toDomainTreeView,
  toGlSubheadVersionCreate,
} from '@common/mappers/crr.mapper';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { createReadStream } from 'fs';
import { FileService } from '@modules/file/file.service';
import * as path from 'path';
import { uploadCRRGlSubheadVersionViaCsvDto } from './dto/upload-crr-subcategory-version.dto';
import { User } from '@common/database/models/user.model';
import {
  buildCsvBuffer,
  buildErrorCsv,
  parseCsvToRows,
  validateCsvRows,
} from '@common/helpers/csv-validation';
import { ClassConstructor } from 'class-transformer';
import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CRR_ERROR_VOCABULARY } from '@common/error-vocabularies/crr.error.vocabulary';
import { equalStrings } from '@common/helpers/string.helper';
import { computeHashV1 } from './dto/hash';
import { CrrGlSubheadRepository } from './repositories/crr-gl-subhead.repository';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { Readable } from 'stream';

@Injectable()
export class CrrService {
  constructor(
    private readonly crrDomainRepository: CrrDomainRepository,
    private readonly crrSubcategoryRepository: CrrSubcategoryRepository,
    private readonly crrGlSubheadRepository: CrrGlSubheadRepository,
    private readonly crrGlSubheadVersionRepository: CrrGlSubheadVersionRepository,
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
        'CRR_GL_Subhead_Version_Template.csv',
      );
      return createReadStream(p);
    }

    const fileKey = this.appConfigService.awsS3CrrImportTemplateFileName;
    const bucketName = this.appConfigService.awsS3BucketNameCrrImportTemplate;

    return await this.fileService.getFileFromS3(bucketName, fileKey);
  }

  async processUpload(
    glSubheadId: number,
    file: Express.Multer.File,
    dto: ClassConstructor<uploadCRRGlSubheadVersionViaCsvDto>,
    user: User,
    //@TODO add valid interface to the response
  ): Promise<TProcessUploadResult> {
    // @TODO: Add user validation
    if (!file?.buffer) throw new BadRequestException('No file');
    const { records, headers } = parseCsvToRows(file.buffer);
    if (!records.length) throw new BadRequestException('Empty file');

    // 1. Main validation against DTO
    const validations = await validateCsvRows(records, dto);

    // 2. CRR specific validations
    const glSubhead = await this.crrGlSubheadRepository.findOne(
      glSubheadId,
      undefined,
      [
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
      ],
    );

    if (!glSubhead || !glSubhead.subcategory || !glSubhead.subcategory.domain) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_NOT_FOUND,
      );
    }

    const expectedSubcategoryName = glSubhead?.subcategory?.name;
    const expectedDomainName = glSubhead?.subcategory?.domain?.name;

    for (const v of validations) {
      const costDomain = v.raw['Cost_Domain'];
      const costSubcategory = v.raw['Cost_Subcategory'];
      if (!equalStrings(costDomain, expectedDomainName)) {
        v.errors.push(`Cost_Domain must be "${expectedDomainName}"`);
      }
      if (!equalStrings(costSubcategory, expectedSubcategoryName)) {
        v.errors.push(`Cost_Subcategory must be "${expectedSubcategoryName}"`);
      }
    }

    // Return CSV with validation 1/2 errors
    const invalid = validations.filter((v) => v.errors.length);
    if (invalid.length) {
      const csv = buildErrorCsv(validations, headers, 'errors');
      return {
        result: 'csv-error' as const,
        filename: `crr-errors-${new Date().toISOString().slice(0, 10)}.csv`,
        csv,
      };
    }

    // 3. Validate version hash uniqueness in file
    const dtos = validations.map(
      (v) => v.dto!,
    ) as uploadCRRGlSubheadVersionViaCsvDto[];
    const itemsWithHash = dtos.map((d) => {
      const hash = computeHashV1(d);
      return { dto: d, hash };
    });

    const dupInFile = new Map<string, number>();
    for (const { hash } of itemsWithHash) {
      dupInFile.set(hash, (dupInFile.get(hash) ?? 0) + 1);
    }
    const hasDupes = Array.from(dupInFile.values()).some((c) => c > 1);
    if (hasDupes) {
      const rows = records.map((raw, i) => {
        const hash = itemsWithHash[i].hash;
        const errors =
          (dupInFile.get(hash) ?? 0) > 1 ? ['Duplicate in this file'] : [];
        return { raw, errors, dto: dtos[i] };
      });
      const csv = buildErrorCsv(rows, headers, 'errors');
      return {
        result: 'csv-error' as const,
        filename: `crr-errors-${new Date().toISOString().slice(0, 10)}.csv`,
        csv,
      };
    }

    const transaction = await this.sequelize.transaction();

    try {
      // 4. DB actions
      // 4a. Lock GL Subhead for update
      await this.crrGlSubheadRepository.lockForUpdate(glSubheadId, transaction);

      // 4b. Determine base for version numbering
      const maxVersion =
        await this.crrGlSubheadVersionRepository.getMaxVersionNumber(
          glSubheadId,
          transaction,
        );
      const versionBase = Number(maxVersion) || 0;

      // 4c. Determine upload batch id
      const maxUploadBatchId =
        await this.crrGlSubheadVersionRepository.getMaxUploadBatchId(
          glSubheadId,
          transaction,
        );
      const uploadBatchId = (Number(maxUploadBatchId) || 0) + 1;

      // 4d. Check duplicates by hash
      const hashes = itemsWithHash.map((i) => i.hash);
      if (hashes.length) {
        const existingHashes =
          await this.crrGlSubheadVersionRepository.findExistingHashes(
            glSubheadId,
            hashes,
            transaction,
          );
        if (existingHashes.length) {
          const set = new Set(existingHashes.map((h) => h.hash));
          const rows = records.map((raw, i) => ({
            raw,
            errors: set.has(itemsWithHash[i].hash)
              ? ['Duplicate of an existing version']
              : [],
            dto: dtos[i],
          }));
          const csv = buildErrorCsv(rows, headers, 'errors');
          await transaction.rollback();
          return {
            result: 'csv-error' as const,
            filename: `crr-errors-${new Date().toISOString().slice(0, 10)}.csv`,
            csv,
          };
        }
      }

      // 4e. Build insert records
      const createdBySnapshot = {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
      };

      const insertRecords = dtos.map((d, idx) =>
        toGlSubheadVersionCreate(d, {
          glSubheadId,
          versionNumber: versionBase + idx + 1,
          uploadBatchId,
          fileName: file.originalname,
          createdBy: user.id ?? null,
          createdBySnapshot,
          hash: itemsWithHash[idx].hash,
        }),
      );

      await this.crrGlSubheadVersionRepository.bulkCreate(
        insertRecords,
        transaction,
      );

      await transaction.commit();

      return { result: 'ok', inserted: records.length };
    } catch (error) {
      await transaction.rollback();
      this.logger.error('CRR GL Subhead Version upload failed', error as Error);
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async deleteCrrGlSubheadVersion(versionId: number): Promise<void> {
    const deletedCount =
      await this.crrGlSubheadVersionRepository.softDeleteById(versionId);
    if (deletedCount === 0) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_NOT_FOUND,
      );
    }
  }

  async downloadVersion(
    versionId: number,
    dto: downloadCrrGlSubheadVersionDto,
  ): Promise<StreamableFile> {
    const type = (dto?.fileType ?? 'csv').toLowerCase();
    if (type !== 'csv') {
      throw new BadRequestException(CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE);
    }

    const version = await this.crrGlSubheadVersionRepository.findOne(versionId);
    if (!version) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_NOT_FOUND,
      );
    }

    const row = toCsvRowFromVersion(version);
    const buf = buildCsvBuffer([row], {
      columns: GL_SUBHEAD_VERSION_CSV_COLUMNS,
    });

    const filename = `crr_gl_subhead_version_${versionId}.csv`;

    return new StreamableFile(Readable.from([buf]), {
      type: 'text/csv',
      disposition: `attachment; filename="${filename}"`,
    });
  }
}
