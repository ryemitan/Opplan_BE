import { Sequelize } from 'sequelize-typescript';
import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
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
  TCrrGlSubheadVersionViewMinimal,
  TCrrHierarchyTreeResponse,
  TEnrichedCrrValidation,
  TOrgLookups,
  TOrgResolve,
  TProcessUploadCrrResult,
} from '@common/types/crr.types';
import {
  toCsvRowFromVersionRow,
  toDomainTreeView,
  toGlSubheadVersionRowCreate,
  toValidationRow,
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
import { CrrGlSubhead } from '@common/database/models/crr-gl-subhead.model';
import { CRR_ERROR_VOCABULARY } from '@common/error-vocabularies/crr.error.vocabulary';
import { equalStrings } from '@common/helpers/string.helper';
import { computeHashV1, normalizeDtosForHashingV1 } from './dto/hash';
import { CrrGlSubheadRepository } from './repositories/crr-gl-subhead.repository';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { Readable } from 'stream';
import { CrrGlSubheadVersionRowRepository } from './repositories/crr-gl-subhead-version-row.repository';
import { CreationAttributes, Transaction } from 'sequelize';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import { CrrGlSubheadVersionRow } from '@common/database/models/crr-gl-subhead-version-row.model';
import {
  sortCsvRowsDeterministically,
  sortValidationRowsDeterministically,
} from './dto/utils';
import { ECrrSupportedFileTypes } from './constants/crr-supported-file-types.enum';
import {
  detectFileKind,
  parseSpreadsheetToRows,
} from '@common/helpers/import-files-validation';
import {
  buildErrorXlsx,
  buildXlsxBuffer,
} from '@common/helpers/xlsx-validation';
import { DivisionRepository } from '@modules/division/division.repository';
import { DepartmentRepository } from '@modules/department/department.repository';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';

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
    private readonly divisionRepository: DivisionRepository,
    private readonly departmentRepository: DepartmentRepository,
    private logger: AppLogger,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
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

    // divs deps validation
    const lookups = await this.buildOrgLookups(records);
    const enrichedValidations: TEnrichedCrrValidation[] = validations.map(
      (v) => ({ ...v }),
    );

    for (const v of enrichedValidations) {
      const costDomain = v.raw['Cost_Domain'];
      const costSubcategory = v.raw['Cost_Subcategory'];
      if (!equalStrings(costDomain, expectedDomainName)) {
        v.errors.push(`Cost_Domain must be "${expectedDomainName}"`);
      }
      if (!equalStrings(costSubcategory, expectedSubcategoryName)) {
        v.errors.push(`Cost_Subcategory must be "${expectedSubcategoryName}"`);
      }

      const { errors, resolved } = this.validateDivisionAndDepartmentShortNames(
        v.raw['Function'],
        v.raw['Department'],
        lookups,
      );
      if (errors.length) {
        v.errors.push(...errors);
      } else {
        v.resolved = resolved!;
      }
    }

    const { isXlsx } = detectFileKind(file.mimetype, file.originalname);

    // Return CSV with validation 1/2 errors
    const invalid = enrichedValidations.filter((v) => v.errors.length);
    if (invalid.length) {
      const actorCtx = await this.auditActorContext.forUser(user);
      if (actorCtx) {
        this.auditLogService.logAction({
          entityType: EAuditEntity.CRR,
          entityId: glSubheadId,
          entityName: `${expectedDomainName}, ${glSubhead.name}`,
          metadata: { glSubheadId },
          snapshot: {
            domainName: expectedDomainName,
            subCategoryName: expectedSubcategoryName,
            glSubheadName: glSubhead.name,
          },
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          actionType: EAuditAction.FAILED_UPLOAD_VERSION,
          extra: {
            failureStatus: 'Validation Error',
            fileName: file.originalname,
          },
        });
      }

      const filename = `crr-errors-${new Date().toISOString().slice(0, 10)}.${isXlsx ? 'xlsx' : 'csv'}`;

      if (isXlsx) {
        const xlsx = await buildErrorXlsx(
          enrichedValidations,
          headers,
          'errors',
        );
        return {
          result: 'xlsx-error' as const,
          filename,
          xlsx,
        };
      } else {
        const csv = buildErrorCsv(enrichedValidations, headers, 'errors');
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

      const versionRowInsertRecords = enrichedValidations.map((e) =>
        toGlSubheadVersionRowCreate(e.dto!, {
          versionId: version.id,
          resolved: e.resolved,
        }),
      );
      await this.crrGlSubheadVersionRowRepository.bulkCreate(
        versionRowInsertRecords,
        transaction,
      );

      // promote new version as actual
      await this.crrGlSubheadVersionRepository.update(
        { isActual: false },
        {
          where: { glSubheadId: version.glSubheadId, isActual: true },
          transaction,
        },
      );

      await this.crrGlSubheadVersionRepository.update(
        { isActual: true },
        { where: { id: version.id }, transaction },
      );

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(user);
      if (actorCtx) {
        const auditBase = this.buildCrrVersionAuditPayload(glSubhead, version);
        const actorFields = {
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
        };

        this.auditLogService.logAction({
          entityType: EAuditEntity.CRR,
          entityId: version.id,
          ...auditBase,
          ...actorFields,
          actionType: EAuditAction.UPLOAD_VERSION,
          extra: {
            versionNumber: version.versionNumber,
            uploadBatchId,
            fileName: file.originalname,
          },
        });

        this.auditLogService.logAction({
          entityType: EAuditEntity.CRR,
          entityId: version.id,
          ...auditBase,
          ...actorFields,
          actionType: EAuditAction.SET_NEW_ACTUAL_VERSION,
          extra: {
            versionNumber: version.versionNumber,
          },
        });
      }

      return { result: 'ok', inserted: records.length };
    } catch (error) {
      await transaction.rollback();
      this.logger.error('CRR GL Subhead Version upload failed', error as Error);

      if (error instanceof BadRequestException) {
        const actorCtx = await this.auditActorContext.forUser(user);
        if (actorCtx) {
          this.auditLogService.logAction({
            entityType: EAuditEntity.CRR,
            entityId: glSubheadId,
            entityName: `${expectedDomainName}, ${glSubhead.name}`,
            metadata: { glSubheadId },
            snapshot: {
              domainName: expectedDomainName,
              subCategoryName: expectedSubcategoryName,
              glSubheadName: glSubhead.name,
            },
            actor: actorCtx.actor,
            ...(actorCtx.actorRoles?.length
              ? { actorRoles: actorCtx.actorRoles }
              : {}),
            actionType: EAuditAction.FAILED_UPLOAD_VERSION,
            extra: {
              failureStatus: 'Duplicate Content',
              fileName: file.originalname,
            },
          });
        }
      }

      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async deleteCrrGlSubheadVersion(
    versionId: number,
    sessionUser?: User,
  ): Promise<void> {
    const version = await this.crrGlSubheadVersionRepository.findOne(versionId);
    if (!version) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_NOT_FOUND,
      );
    }
    if (version?.isActual === true) {
      throw new BadRequestException(
        CRR_ERROR_VOCABULARY.ACTUAL_VERSIONS_CANNOT_BE_DELETED,
      );
    }
    await this.crrGlSubheadVersionRepository.softDeleteById(versionId);

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      await this.logCrrVersionAuditAction(
        version,
        EAuditAction.DELETE_VERSION,
        actorCtx,
        { versionNumber: version.versionNumber },
      );
    }
  }

  async deleteInvalidatedCrrGlSubheadVersion(versionId: number): Promise<void> {
    const version = await this.crrGlSubheadVersionRepository.findOne(versionId);
    if (!version) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_NOT_FOUND,
      );
    }
    if (version.isValidated === true) {
      throw new BadRequestException(
        CRR_ERROR_VOCABULARY.ONLY_INVALIDATED_VERSIONS_CAN_BE_DELETED,
      );
    }
    await this.crrGlSubheadVersionRepository.delete({
      where: {
        id: versionId,
      },
    });
  }

  async downloadVersion(
    versionId: number,
    dto: DownloadCrrGlSubheadVersionDto,
    sessionUser?: User,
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
          include: [
            {
              model: Division,
              as: 'divisionRel',
              required: false,
              attributes: ['id', 'shortName'],
            },
            {
              model: Department,
              as: 'departmentRel',
              required: false,
              attributes: ['id', 'shortName'],
            },
          ],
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

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      await this.logCrrVersionAuditAction(
        version,
        EAuditAction.DOWNLOAD_VERSION,
        actorCtx,
        { versionNumber: version.versionNumber, fileType: type },
      );
    }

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

  async downloadVersionErrorReport(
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
          include: [
            {
              model: Division,
              as: 'divisionRel',
              required: false,
              attributes: ['id', 'shortName'],
            },
            {
              model: Department,
              as: 'departmentRel',
              required: false,
              attributes: ['id', 'shortName'],
            },
          ],
        },
      ],
    );
    if (!version) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_NOT_FOUND,
      );
    }
    if (version.isValidated === true) {
      throw new BadRequestException(
        CRR_ERROR_VOCABULARY.ERROR_REPORT_NOT_AVAILABLE_FOR_VALIDATED_VERSIONS,
      );
    }

    const validations = (version.versionRows ?? []).map((vr) =>
      toValidationRow(vr, version),
    );
    sortValidationRowsDeterministically(validations);

    const headers: string[] = [...GL_SUBHEAD_VERSION_CSV_COLUMNS];
    const isXlsx = type === ECrrSupportedFileTypes.XLSX;
    const filename = `crr-errors-${new Date().toISOString().slice(0, 10)}.${isXlsx ? 'xlsx' : 'csv'}`;

    if (isXlsx) {
      const xlsx = await buildErrorXlsx(validations, headers, 'errors');
      return new StreamableFile(Readable.from([xlsx]), {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        disposition: `attachment; filename="${filename}"`,
      });
    } else {
      const csv = buildErrorCsv(validations, headers, 'errors');
      return new StreamableFile(Readable.from([csv]), {
        type: 'text/csv',
        disposition: `attachment; filename="${filename}"`,
      });
    }
  }

  private buildCrrVersionAuditPayload(
    glSubhead: CrrGlSubhead,
    version: Pick<
      CrrGlSubheadVersion,
      'id' | 'versionNumber' | 'uploadBatchId' | 'glSubheadId'
    >,
  ): {
    entityName: string;
    metadata: { glSubheadId: number };
    snapshot: Record<string, unknown>;
  } {
    const domainName = glSubhead.subcategory.domain.name;
    const subCategoryName = glSubhead.subcategory.name;
    const glSubheadName = glSubhead.name;

    return {
      entityName: `${domainName}, ${glSubheadName}`,
      metadata: { glSubheadId: version.glSubheadId },
      snapshot: {
        domainName,
        subCategoryName,
        glSubheadName,
        uploadBatchId: version.uploadBatchId,
        versionNumber: version.versionNumber,
      },
    };
  }

  private async logCrrVersionAuditAction(
    version: Pick<
      CrrGlSubheadVersion,
      'id' | 'versionNumber' | 'uploadBatchId' | 'glSubheadId'
    >,
    actionType: EAuditAction,
    actorCtx: Awaited<ReturnType<AuditActorContextService['forUser']>>,
    extra?: Record<string, unknown>,
  ): Promise<void> {
    if (!actorCtx) {
      return;
    }

    const glSubhead = await this.crrGlSubheadRepository.findWithHierarchy(
      version.glSubheadId,
    );
    if (!glSubhead?.subcategory?.domain) {
      return;
    }

    const auditBase = this.buildCrrVersionAuditPayload(glSubhead, version);
    this.auditLogService.logAction({
      entityType: EAuditEntity.CRR,
      entityId: version.id,
      ...auditBase,
      actor: actorCtx.actor,
      ...(actorCtx.actorRoles?.length
        ? { actorRoles: actorCtx.actorRoles }
        : {}),
      actionType,
      ...(extra ? { extra } : {}),
    });
  }

  private async buildOrgLookups(
    records: Record<string, string>[],
    tx?: Transaction,
  ): Promise<TOrgLookups> {
    const divisionShortNames = new Set<string>();
    const departmentShortNames = new Set<string>();

    for (const r of records) {
      const div = r['Function']?.trim();
      const dep = r['Department']?.trim();
      if (div) divisionShortNames.add(div);
      if (dep) departmentShortNames.add(dep);
    }

    const divisions = await this.divisionRepository.findAll(tx, {
      shortName: Array.from(divisionShortNames),
    });
    const departments = await this.departmentRepository.findAll(tx, {
      shortName: Array.from(departmentShortNames),
    });

    return {
      divByShortName: new Map(
        divisions.map((d) => [
          d.shortName,
          { id: d.id, shortName: d.shortName },
        ]),
      ),
      depByShortName: new Map(
        departments.map((d) => [
          d.shortName,
          { id: d.id, shortName: d.shortName, divisionId: d.divisionId },
        ]),
      ),
    };
  }

  private validateDivisionAndDepartmentShortNames(
    divisionShortName: string,
    departmentShortName: string,
    lookups: TOrgLookups,
  ): { errors: string[]; resolved?: TOrgResolve } {
    const errors: string[] = [];
    const depKey = String(departmentShortName ?? '').trim();
    const divKey = String(divisionShortName ?? '').trim();

    if (!depKey) {
      errors.push('Department should not be empty');
      return { errors };
    }

    const dep = lookups.depByShortName.get(depKey);
    if (!dep) {
      errors.push(
        `Invalid or inconsistent Function/Department. Please check the short names and reporting hierarchy.`,
      );
      return { errors };
    }

    if (dep.divisionId) {
      if (!divKey) {
        errors.push(`Function should not be empty`);
        return { errors };
      }
      const div = lookups.divByShortName.get(divKey);
      if (!div) {
        errors.push(
          `Invalid or inconsistent Function/Department. Please check the short names and reporting hierarchy.`,
        );
        return { errors };
      }
      if (dep.divisionId !== div.id) {
        errors.push('This Department does not report to the stated Division');
      }

      return {
        errors,
        resolved: {
          divisionId: div.id,
          departmentId: dep.id,
          divisionSnapshot: { id: div.id, shortName: div.shortName },
          departmentSnapshot: {
            id: dep.id,
            shortName: dep.shortName,
          },
        },
      };
    }

    if (divKey) {
      errors.push('Function should be empty');
      return { errors };
    }

    return {
      errors,
      resolved: {
        divisionId: null,
        departmentId: dep.id,
        divisionSnapshot: null,
        departmentSnapshot: {
          id: dep.id,
          shortName: dep.shortName,
        },
      },
    };
  }

  async promoteCrrGlSubheadVersionAsActual(
    versionId: number,
    sessionUser?: User,
  ): Promise<TCrrGlSubheadVersionViewMinimal> {
    const v = await this.crrGlSubheadVersionRepository.findOne(versionId);
    if (!v) {
      throw new NotFoundException(
        CRR_ERROR_VOCABULARY.CRR_GL_SUBHEAD_VERSION_NOT_FOUND,
      );
    }
    if (v.isDeleted || !v.isValidated) {
      throw new BadRequestException(
        CRR_ERROR_VOCABULARY.CANNOT_PROMOTE_INVALIDATED_OR_DELETED_VERSION,
      );
    }
    if (v.isActual) {
      return { id: v.id, versionNumber: v.versionNumber, isActual: v.isActual };
    }

    const tx = await this.sequelize.transaction();
    try {
      await this.crrGlSubheadVersionRepository.update(
        { isActual: false },
        {
          where: { glSubheadId: v.glSubheadId, isActual: true },
          transaction: tx,
        },
      );

      await this.crrGlSubheadVersionRepository.update(
        { isActual: true },
        { where: { id: v.id }, transaction: tx },
      );

      await tx.commit();

      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        await this.logCrrVersionAuditAction(
          v,
          EAuditAction.SET_NEW_ACTUAL_VERSION,
          actorCtx,
          { versionNumber: v.versionNumber },
        );
      }

      return { id: v.id, versionNumber: v.versionNumber, isActual: v.isActual };
    } catch (err) {
      await tx.rollback();
      throw new HttpException(
        err?.message ?? 'Internal error',
        err?.status ?? 500,
      );
    }
  }
}
