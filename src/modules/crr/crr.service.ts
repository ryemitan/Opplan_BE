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
  DownloadCrrGlSubheadTemplateDto,
  DownloadCrrGlSubheadVersionDto,
  getCrrHierarchyTreeDto,
} from './dto/crr.dto';
import {
  GL_SUBHEAD_VERSION_CSV_COLUMNS,
  TCrrHierarchyTreeResponse,
  TProcessUploadCrrResult,
} from '@common/types/crr.types';
import {
  toCsvRowFromVersionRow,
  toDomainTreeView,
  toGlSubheadVersionRowCreate,
} from '@common/mappers/crr.mapper';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { createReadStream } from 'fs';
import { FileService } from '@modules/file/file.service';
import * as path from 'path';
import { uploadCRRGlSubheadVersionViaCsvDto } from './dto/upload-crr-gl-subhead-version.dto';
import { User } from '@common/database/models/user.model';
import {
  buildCsvBuffer,
  buildErrorCsv,
  validateRows,
} from '@common/helpers/csv-validation';
import { ClassConstructor } from 'class-transformer';
import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CRR_ERROR_VOCABULARY } from '@common/error-vocabularies/crr.error.vocabulary';
import { equalStrings } from '@common/helpers/string.helper';
import { computeHashV1, normalizeDtosForHashingV1 } from './dto/hash';
import { CrrGlSubheadRepository } from './repositories/crr-gl-subhead.repository';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { Readable } from 'stream';
import { CrrGlSubheadVersionRowRepository } from './repositories/crr-gl-subhead-version-row.repository';
import { CreationAttributes } from 'sequelize';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import { CrrGlSubheadVersionRow } from '@common/database/models/crr-gl-subhead-version-row.model';
import { sortCsvRowsDeterministically } from './dto/utils';
import { ECrrSupportedFileTypes } from './constants/crr-supported-file-types.enum';
import {
  detectFileKind,
  parseSpreadsheetToRows,
} from '@common/helpers/import-files-validation';
import {
  buildErrorXlsx,
  buildXlsxBuffer,
} from '@common/helpers/xlsx-validation';

@Injectable()
export class CrrService {
  constructor(
    private readonly crrDomainRepository: CrrDomainRepository,
    private readonly crrSubcategoryRepository: CrrSubcategoryRepository,
    private readonly crrGlSubheadRepository: CrrGlSubheadRepository,
    private readonly crrGlSubheadVersionRepository: CrrGlSubheadVersionRepository,
    private readonly crrGlSubheadVersionRowRepository: CrrGlSubheadVersionRowRepository,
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

  async getImportTemplate(
    dto: DownloadCrrGlSubheadTemplateDto,
  ): Promise<Readable> {
    const fileType = dto.fileType;

    if (this.appConfigService.appEnv === ENodeEnv.LOCAL) {
      const p = path.resolve(
        process.cwd(),
        'assets',
        'import-templates',
        fileType === ECrrSupportedFileTypes.XLSX
          ? 'CRR_GL_Subhead_Version_Template.xlsx'
          : 'CRR_GL_Subhead_Version_Template.csv',
      );
      return createReadStream(p);
    }

    const fileKey =
      fileType === ECrrSupportedFileTypes.XLSX
        ? this.appConfigService.awsS3CrrImportTemplateFileNameXlsx
        : this.appConfigService.awsS3CrrImportTemplateFileName;

    const bucketName = this.appConfigService.awsS3BucketNameCrrImportTemplate;

    return await this.fileService.getFileFromS3(bucketName, fileKey);
  }

  async processUpload(
    glSubheadId: number,
    file: Express.Multer.File,
    dto: ClassConstructor<uploadCRRGlSubheadVersionViaCsvDto>,
    user: User,
  ): Promise<TProcessUploadCrrResult> {
    if (!file?.buffer) throw new BadRequestException('No file');
    const { records, headers } = parseSpreadsheetToRows(
      file.buffer,
      file.mimetype,
      file.originalname,
    );
    if (!records.length) throw new BadRequestException('Empty file');

    // 1. Main validation against DTO
    const validations = await validateRows(records, dto);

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

    const { isXlsx } = detectFileKind(file.mimetype, file.originalname);

    // Return CSV with validation 1/2 errors
    const invalid = validations.filter((v) => v.errors.length);
    if (invalid.length) {
      const filename = `crr-errors-${new Date().toISOString().slice(0, 10)}.${isXlsx ? 'xlsx' : 'csv'}`;

      if (isXlsx) {
        const xlsx = await buildErrorXlsx(validations, headers, 'errors');
        return {
          result: 'xlsx-error' as const,
          filename,
          xlsx,
        };
      } else {
        const csv = buildErrorCsv(validations, headers, 'errors');
        return {
          result: 'csv-error' as const,
          filename,
          csv,
        };
      }
    }

    const transaction = await this.sequelize.transaction();

    try {
      // 3. DB actions
      // 3a. Lock GL Subhead for update
      await this.crrGlSubheadRepository.lockForUpdate(glSubheadId, transaction);

      // 3b. Determine base for version numbering
      const maxVersion =
        await this.crrGlSubheadVersionRepository.getMaxVersionNumber(
          glSubheadId,
          transaction,
        );
      const versionBase = Number(maxVersion) || 0;

      // 3c. Determine upload batch id
      const maxUploadBatchId =
        await this.crrGlSubheadVersionRepository.getMaxUploadBatchId(
          glSubheadId,
          transaction,
        );
      const uploadBatchId = (Number(maxUploadBatchId) || 0) + 1;

      // 3d. Check duplicates by hash
      const dtos = validations.map((v) => v.dto!);
      const normalizedDtos = dtos.map((dto) => normalizeDtosForHashingV1(dto));
      const hash = computeHashV1(normalizedDtos);
      const hashExists =
        await this.crrGlSubheadVersionRepository.findHashExists(
          glSubheadId,
          hash,
          transaction,
        );
      if (hashExists) {
        throw new BadRequestException(
          CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_DUPLICATE,
        );
      }

      // 3e. Build insert records
      const version = await this.crrGlSubheadVersionRepository.create(
        {
          glSubheadId,
          versionNumber: versionBase + 1,
          uploadBatchId,
          fileName: file.originalname,
          createdBy: user.id ?? null,
          createdBySnapshot: {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
          },
          hash,
        } as CreationAttributes<CrrGlSubheadVersion>,
        transaction,
      );

      const versionRowInsertRecords = dtos.map((d) =>
        toGlSubheadVersionRowCreate(d, {
          versionId: version.id,
        }),
      );
      await this.crrGlSubheadVersionRowRepository.bulkCreate(
        versionRowInsertRecords,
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
    dto: DownloadCrrGlSubheadVersionDto,
  ): Promise<StreamableFile> {
    const type = (dto?.fileType ?? 'csv').toLowerCase();
    if (
      type !== ECrrSupportedFileTypes.CSV &&
      type !== ECrrSupportedFileTypes.XLSX
    ) {
      throw new BadRequestException(CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE);
    }

    const version = await this.crrGlSubheadVersionRepository.findOne(
      versionId,
      undefined,
      [
        {
          model: CrrGlSubheadVersionRow,
          as: 'versionRows',
          required: false,
        },
      ],
    );
    if (!version) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_NOT_FOUND,
      );
    }

    const rows = (version.versionRows ?? []).map((vr) =>
      toCsvRowFromVersionRow(vr, version),
    );
    sortCsvRowsDeterministically(rows);

    const baseName = `crr_gl_subhead_${version.glSubheadId}_v${version.versionNumber}`;
    if (type === ECrrSupportedFileTypes.XLSX) {
      const buf = await buildXlsxBuffer(
        rows,
        GL_SUBHEAD_VERSION_CSV_COLUMNS,
        'version',
      );
      const filename = `${baseName}.xlsx`;
      return new StreamableFile(Readable.from([buf]), {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        disposition: `attachment; filename="${filename}"`,
      });
    }

    const buf = buildCsvBuffer(rows, {
      columns: GL_SUBHEAD_VERSION_CSV_COLUMNS,
    });
    const filename = `${baseName}.csv`;
    return new StreamableFile(Readable.from([buf]), {
      type: 'text/csv',
      disposition: `attachment; filename="${filename}"`,
    });
  }
}
