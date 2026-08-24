/* eslint-disable no-console */
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { DepartmentService } from '@modules/department/department.service';
import { DivisionService } from '@modules/division/division.service';
import {
  EOperationPlanEntityType,
  ESectionContentType,
} from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan.error.vocabulary';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { OP_PLAN_ARCHIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-archive.error.vocabulary';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { TDepartmentResponse } from '@common/types/department.types';
import { TDivisionResponse } from '@common/types/division.types';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { CreateOperationPlanDto } from '@modules/operation-plan/dto/create-operation-plan.dto';
import { UserService } from '@modules/user/user.service';
import { GetOperationPlanListDto } from '@modules/operation-plan/dto/get-operation-plan-list.dto';
import { FileService } from '@modules/file/file.service';
import { OperationPlanImageRepository } from '@modules/operation-plan/repositories/operation-plan-image.repository';
import { OperationPlanImage } from '@common/database/schemas/operation-plan-image.schema';
import { Table } from '@common/database/schemas/table.schema';
import {
  createDescriptionObject,
  createEmptyRichText,
  createIncludedChildrenStyles,
  createSubsectionObject,
} from '@common/helpers/op.helper';
import {
  DiffResult,
  IOPEntityIds,
} from '@common/interfaces/operation-plan.interface';
import { UserRole } from '@common/database/models/user-role.model';
import { Cron } from '@nestjs/schedule';
import { EDepartmentType } from '@common/enums/department';
import { GetObjectivesByOpDto } from '@modules/operation-plan/dto/get-objectives-by-op.dto';
import { ObjectiveService } from '@modules/objective/objective.service';
import { ObjectiveEntity } from '@modules/objective/entities/objective.entity';
import { AssessmentLevelService } from '@modules/assessment-level/assessment.level.service';
import {
  resolveTierId,
  resolveObjectiveTierId,
} from '@modules/operation-plan/utils/resolve-tier-id.util';
import {
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { EActivityType } from '@common/enums/activity-type.enum';
import { GetAllDepartmentsDto } from '@modules/department/dto/department.dto';
import { GetOpUnitsDto } from '@modules/operation-plan/dto/get-op-units.dto';
import { UnitService } from '@modules/unit/unit.service';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { Sequelize } from 'sequelize-typescript';
import { InjectModel } from '@nestjs/sequelize';
import { Measure } from '@common/database/models/measure.model';
import { TargetType } from '@common/database/models/target-type.model';
import { OperationPlanToMeasureService } from '@modules/operation-plan-to-measure/operation-plan-to-measure.service';
import { IUserRoleAssignment } from '@common/interfaces/role-assingment.interface';
import { Op, Transaction } from 'sequelize';
import { GetAvailableMeasureDto } from '@modules/operation-plan/dto/get-available-measure.dto';
import { DashboardDataRepository } from '@modules/operation-plan/repositories/dashboard-data.repository';
import { OperationalPlanVersionService } from '@modules/operational-plan-version/operational-plan-version.service';
import { PdfService } from '@modules/pdf/pdf.service';
import { EPdfType } from '@modules/pdf/enums/pdf-type.enum';
import {
  IActivityEntity,
  IObjectiveActivityEntity,
  IObjectiveActivityNode,
} from '@modules/operation-plan/interfaces/activity-entity.interface';
import { IDbUnit } from '@modules/unit/interfaces/db-unit.interface';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationPlanCommentService } from '@modules/operation-plan/operation-plan-comment.service';
import { OperationPlanCommentNotificationService } from '@modules/operation-plan/operation-plan-comment-notification.service';
import { OperationPlanCommentRepository } from '@modules/operation-plan/repositories/operation-plan-comment.repository';
import { CreateOperationPlanCommentDto } from '@modules/operation-plan/dto/create-operation-plan-comment.dto';
import {
  CreateCommentReplyDto,
  UpdateCommentReplyDto,
  UpdateOperationPlanCommentDto,
} from '@modules/operation-plan/dto/comment-crud.dto';
import { OperationPlanCommentResponseEntity } from '@modules/operation-plan/entities/operation-plan-comment.entity';
import { TOperationPlanCopyWithEntity } from '@common/types/operation-plan.types';
import { RedisService } from '@modules/redis/redis.service';
import { OperationPlanEventService } from '@modules/operation-plan/operation-plan-event.service';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';
import { compareObjects } from '@common/helpers/object.helper';
import {
  detectSectionConflicts,
  hasSections,
} from '@modules/operation-plan/utils/detect-section-conflicts.util';
import { TUserBase } from '@common/types/user.types';
import { getOPOnEditEventKey } from '@modules/operation-plan/events/operation-plan.events';
import { ProgressReportingService } from '@modules/progress-reporting/progress-reporting.service';
import { CreatedByUser } from '@common/database/schemas/created-by-user.schema';
import { ObjectId, Types } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { buildOpAuditMetadata } from '@modules/audit-log/helpers/op-audit-metadata.helper';
import { collectChangedSectionLabelsFromDiffs } from '@modules/audit-log/helpers/op-plan-audit-sections.helper';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { DashboardItemsDataRepository } from '@modules/operation-plan/repositories/dashboard-items-data.repository';
import { OpAttachmentRepository } from '@modules/operation-plan/repositories/op-attachment.repository';
import * as dayjs from 'dayjs';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import { DeleteOperationPlanDto } from '@modules/operation-plan/dto/delete-operation-plan.dto';
import { StuUserActivitiesRepository } from '@modules/operation-plan/repositories/stu-user-activities.repository';
import { StuTableInfoRepository } from '@modules/operation-plan/repositories/stu-table-info.repository';
import { StuInternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-internal-activities.repository';
import { StuExternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-external-activities.repository';
import { HdExternalActivitiesRepository } from '@modules/operation-plan/repositories/hd-external-activities.repository';
import { HdItemsDataRepository } from '@modules/operation-plan/repositories/hd-items-data.repository';
import { HdOtherActivitiesRepository } from '@modules/operation-plan/repositories/hd-other-activities.repository';
import { HdTopInfoRepository } from '@modules/operation-plan/repositories/hd-top-info.repository';
import { HdTotalActivitiesRepository } from '@modules/operation-plan/repositories/hd-total-activities.repository';
import { HdTableInfoRepository } from '@modules/operation-plan/repositories/hd-table-info.repository';
import { MdExternalActivitiesRepository } from '@modules/operation-plan/repositories/md-external-activities.repository';
import { MdOtherActivitiesRepository } from '@modules/operation-plan/repositories/md-other-activities.repository';
import { MdTotalActivitiesRepository } from '@modules/operation-plan/repositories/md-total-activities.repository';
import { MdItemsDataRepository } from '@modules/operation-plan/repositories/md-items-data.repository';
import { MdTableInfoRepository } from '@modules/operation-plan/repositories/md-table-info.repository';
import { MdTopInfoRepository } from '@modules/operation-plan/repositories/md-top-info.repository';
import { Manpower } from '@common/database/schemas/manpower.schema';
import { ManpowerStaff } from '@common/database/schemas/manpower-staff.schema';
import { JobTitleService } from '@modules/job-title/job-title.service';
import { ObjectiveForObjectivesActivitiesHierarchy } from '@modules/objective/interfaces/db-objective.interface';
import { randomUUID } from 'node:crypto';
import {
  assignSectionUids,
  assignSectionIdentity,
} from '@modules/operation-plan/utils/section-uids.util';
import { buildDefaultBudgetTree } from '@modules/operation-plan/utils/default-budget-tree.util';
import { buildWorkProgrammesSection } from '@modules/operation-plan/utils/work-programmes-section.util';
import {
  materializeTemplate,
  MaterializationTemplate,
} from '@modules/operation-plan/utils/materialize-template.util';
import { templatePreviewYear } from '@modules/op-plan-template/utils/template-preview-year.util';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import {
  WorkProgrammePillar,
  WorkProgrammesItem,
} from '@modules/op-plan-template/types/template-item.type';
import { mapCopiedPlanData } from '@modules/operation-plan/utils/map-copied-plan-data.util';
import { expandArchivedConversionLinks } from '@modules/operation-plan/utils/expand-archived-conversion-links.util';
import {
  findBlockingConversionPlans,
  IConversionGatePlan,
} from '@modules/operation-plan/utils/conversion-approval-gate.util';
import {
  buildTemplateStructureReference,
  LEGACY_STRUCTURE_REFERENCE,
  TStructureReference,
} from '@modules/operation-plan/utils/source-structure-reference.util';
import {
  resolveDashboardOrgIds,
  collectDashboardDepartmentIds,
} from '@modules/operation-plan/utils/dashboard-org-ids.util';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { PUBLISH_YEAR_HORIZON } from '@modules/op-plan-template/op-plan-template.constants';
import {
  getEntitiesSection,
  getManpowerSection,
  getObjectivesHierarchySection,
} from '@modules/operation-plan/utils/section-access.util';
import { ExItemsDataRepository } from './repositories/ex-items-data.repository';
import { ExGeneralMetricsRepository } from './repositories/ex-general-metrics.repository';
import { ExTopInfoRepository } from './repositories/ex-top-info.repository';
import { DashboardObjectiveDataRepository } from './repositories/dashboard-objective-data.repository';
import { HdObjectiveRepository } from './repositories/hd-objective.repository';
import { MdObjectiveRepository } from './repositories/md-objective.repository';
import { ActivityDuplicateService } from '@modules/operational-plan-review/services/activity-duplicate.service';
import { WorkProgramService } from '@modules/work-program/work-program.service';
import { OperationalPlanReviewService } from '@modules/operational-plan-review/operational-plan-review.service';
import { ActivityDuplicateDetectionService } from '@modules/operational-plan-review/services/activity-duplicate-detection.service';
import { AppConfigService } from '@modules/app-config/app-config.service';
import {
  GetAllowedYearsParamsDto,
  GetAllowedYearsQueryDto,
} from './dto/get-allowed-years.dto';
import { WorkEntityService } from '@modules/work-entity/work-entity.service';
import { WorkEntityStepRepository } from '@modules/work-entity/repositories/work-entity-step.repository';
import { GetYearsForFilterQueryDto } from './dto/get-years-for-filter-query.dto';
import { Content } from '@common/database/schemas/content.schema';
import { SubsidiaryService } from '@modules/subsidiary/subsidiary.service';
import { TSubsidiaryResponse } from '@common/types/subsidiary.types';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ENTITY_NAME_UPDATED_EVENT,
  EntityNameUpdatedPayload,
} from '@modules/operation-plan/events/entity-name-updated.event';

@Injectable()
export class OperationPlanService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly operationPlanImageRepository: OperationPlanImageRepository,
    private readonly dashboardDataRepository: DashboardDataRepository,
    private readonly dashboardItemsDataRepository: DashboardItemsDataRepository,
    private readonly operationPlanCopyRepository: OperationPlanCopyRepository,
    private readonly departmentService: DepartmentService,
    private readonly divisionService: DivisionService,
    private readonly userService: UserService,
    private readonly fileService: FileService,
    private readonly jobTitleService: JobTitleService,
    private readonly objectiveService: ObjectiveService,
    private readonly assessmentLevelService: AssessmentLevelService,
    private readonly unitService: UnitService,
    private readonly pdfService: PdfService,
    private readonly sequelize: Sequelize,
    private readonly operationPlanToMeasureService: OperationPlanToMeasureService,
    private readonly operationalPlanVersionService: OperationalPlanVersionService,
    private readonly redisService: RedisService,
    private readonly operationPlanEventService: OperationPlanEventService,
    private readonly progressReportingService: ProgressReportingService,
    private readonly opAttachmentRepository: OpAttachmentRepository,
    private readonly operationalPlanReviewRepository: OperationalPlanReviewRepository,
    private readonly activityDuplicateService: ActivityDuplicateService,
    private readonly activityDuplicateDetectionService: ActivityDuplicateDetectionService,
    @InjectModel(Measure) private readonly measureModel: typeof Measure,
    private readonly logger: AppLogger,
    private readonly stuUserActivitiesRepository: StuUserActivitiesRepository,
    private readonly stuTableInfoRepository: StuTableInfoRepository,
    private readonly stuInternalActivitiesRepository: StuInternalActivitiesRepository,
    private readonly stuExternalActivitiesRepository: StuExternalActivitiesRepository,
    private readonly hdExternalActivitiesRepository: HdExternalActivitiesRepository,
    private readonly hdItemsDataRepository: HdItemsDataRepository,
    private readonly hdOtherActivitiesRepository: HdOtherActivitiesRepository,
    private readonly hdTopInfoRepository: HdTopInfoRepository,
    private readonly hdTotalActivitiesRepository: HdTotalActivitiesRepository,
    private readonly hdTableInfoRepository: HdTableInfoRepository,
    private readonly mdExternalActivitiesRepository: MdExternalActivitiesRepository,
    private readonly mdOtherActivitiesRepository: MdOtherActivitiesRepository,
    private readonly mdTotalActivitiesRepository: MdTotalActivitiesRepository,
    private readonly mdItemsDataRepository: MdItemsDataRepository,
    private readonly mdTableInfoRepository: MdTableInfoRepository,
    private readonly mdTopInfoRepository: MdTopInfoRepository,
    private readonly exGeneralMetricsRepository: ExGeneralMetricsRepository,
    private readonly exItemsDataRepository: ExItemsDataRepository,
    private readonly exTopInfoRepository: ExTopInfoRepository,
    private readonly dashboardObjectiveDataRepository: DashboardObjectiveDataRepository,
    private readonly hdObjectiveRepository: HdObjectiveRepository,
    private readonly mdObjectiveRepository: MdObjectiveRepository,
    private readonly workProgramService: WorkProgramService,
    private readonly opPlanTemplateRepository: OpPlanTemplateRepository,
    @Inject(forwardRef(() => OperationalPlanReviewService))
    private readonly operationalPlanReviewService: OperationalPlanReviewService,
    private readonly appConfigService: AppConfigService,
    private readonly workEntityService: WorkEntityService,
    private readonly workEntityStepRepository: WorkEntityStepRepository,
    private readonly subsidiaryService: SubsidiaryService,
    @Inject(forwardRef(() => OperationPlanCommentService))
    private readonly operationPlanCommentService: OperationPlanCommentService,
    @Inject(forwardRef(() => OperationPlanCommentNotificationService))
    private readonly operationPlanCommentNotificationService: OperationPlanCommentNotificationService,
    private readonly operationPlanCommentRepository: OperationPlanCommentRepository,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  private opAuditMetadata(plan: {
    entityType?: EOperationPlanEntityType;
    entityId?: number;
    _id?: unknown;
    id?: unknown;
  }) {
    return buildOpAuditMetadata(plan);
  }

  @OnEvent(ENTITY_NAME_UPDATED_EVENT)
  async handleEntityNameUpdated(payload: EntityNameUpdatedPayload) {
    const { entityId, entityType, shortName, fullName, departmentType } =
      payload;

    let entityLabel: string;
    switch (entityType) {
      case EOperationPlanEntityType.DIVISION:
        entityLabel = 'Division';
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        entityLabel =
          departmentType === EDepartmentType.MANAGEMENT_UNIT
            ? 'Unit'
            : 'Department';
        break;
      default:
        return;
    }

    try {
      await this.operationPlanRepository.updateEntityTitles(
        entityId,
        entityType,
        {
          title: `${fullName} ${entityLabel} (${shortName}) `,
          sectionOneTitle: `Overview of the ${shortName} ${entityLabel}`,
          sectionThreeTitle: `${shortName} Collaboration and Synergies across the Bank`,
          sectionFourTitle: `${shortName}'s Operational Plan for `,
          sectionSixTitle: `Manpower Resources needed to support ${shortName}'s `,
        },
      );
    } catch (error) {
      // Event handlers are fire-and-forget, so we must log failures here
      // instead of letting them be silently swallowed.
      this.logger.error('HANDLE_ENTITY_NAME_UPDATED_FAILED', {
        payload,
        error:
          error instanceof Error
            ? { message: error.message, stack: error.stack }
            : error,
      });
      throw error;
    }
  }

  /**
   * True when conflict detection should short-circuit to "no differences"
   * regardless of content: the main plan hasn't been published since the copy
   * was forked, or the copy's conflicts were resolved after main's last
   * publish. Shared by the legacy 2-way check and the 3-way section check so
   * both honour the same resolution-suppression semantics.
   */
  private shouldSkipConflictCheck(
    mainOperationPlan: OperationPlan,
    operationPlanCopy: OperationPlanCopy,
  ): boolean {
    const updated =
      mainOperationPlan.publishedAt && dayjs(mainOperationPlan.publishedAt);
    const create = dayjs(operationPlanCopy.createdAt);
    const lastTimeResolved =
      operationPlanCopy.lastTimeResolved &&
      dayjs(operationPlanCopy.lastTimeResolved);
    if (!updated || updated.isBefore(create) || updated.isSame(create)) {
      return true;
    }
    if (lastTimeResolved && lastTimeResolved.isAfter(updated)) {
      return true;
    }
    return false;
  }

  /**
   * True when there are raw differences but the copy was already resolved at or
   * after main's last update — so the differences are stale and must not
   * re-surface as a conflict.
   */
  private conflictsSuppressedByResolution(
    mainOperationPlan: OperationPlan,
    operationPlanCopy: OperationPlanCopy,
    hasDifferences: boolean,
  ): boolean {
    return (
      hasDifferences &&
      operationPlanCopy.isConflictsResolved &&
      !!operationPlanCopy.lastTimeResolved &&
      new Date(mainOperationPlan.updatedAt) <=
        new Date(operationPlanCopy.lastTimeResolved)
    );
  }

  /**
   * 3-way, section-keyed conflict detection (AOP-3677). Preserves the same
   * date/resolution suppression as the legacy 2-way path, but only reports a
   * section that diverged in BOTH the published main and this copy relative to
   * the fork-time `baseSections`. Copies forked before `baseSections` shipped
   * fall back to the legacy whole-document 2-way diff (safe: may over-report,
   * never loses data).
   */
  private findSectionConflictsWithDateCheck(
    mainOperationPlan: OperationPlan,
    operationPlanCopy: OperationPlanCopy,
  ): DiffResult[] {
    if (this.shouldSkipConflictCheck(mainOperationPlan, operationPlanCopy)) {
      return [];
    }

    // A present-but-empty `baseSections` is not a trustworthy ancestor, so it
    // falls back to the legacy 2-way diff alongside genuinely-legacy copies.
    const conflicts = hasSections(operationPlanCopy.baseSections)
      ? detectSectionConflicts(
          operationPlanCopy.baseSections,
          mainOperationPlan.sections,
          operationPlanCopy.sections,
        ).conflicts
      : compareObjects(mainOperationPlan, operationPlanCopy);

    if (
      this.conflictsSuppressedByResolution(
        mainOperationPlan,
        operationPlanCopy,
        conflicts.length > 0,
      )
    ) {
      return [];
    }

    return conflicts;
  }

  async getOPByStatusAndEntityId(
    status: EOperationPlanStatus,
    entityId: number,
    entityType: EOperationPlanEntityType,
  ) {
    return this.operationPlanRepository.getOPStatusAndId(
      status,
      entityId,
      entityType,
    );
  }

  async getOPByStatusesAndEntityId(
    statuses: EOperationPlanStatus[],
    entityId: number,
    entityType: EOperationPlanEntityType,
  ) {
    return this.operationPlanRepository.getOPByStatusesAndEntityId(
      statuses,
      entityId,
      entityType,
    );
  }

  //list should match cleared, executive review, or approved statuses
  async getOPPlanListForEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<{ count: number; rows: Record<string, unknown>[] }> {
    const opList = await this.operationPlanRepository.findPriorOPPlansForEntity(
      entityType,
      entityId,
    );
    if (!opList.rows.length) {
      return {
        count: 0,
        rows: [],
      };
    }
    // Replace _id to id for each row
    return {
      ...opList,
      rows: opList.rows.map(({ _id, ...rest }) => ({
        id: _id,
        ...rest,
      })),
    };
  }

  /**
   * Creates a new OP Plan for `year` by copying data from an existing plan
   * (AOP-6775). Unlike the legacy 1:1 clone, the new plan's **structure and
   * title always come from the target year's published template** — identical
   * to from-scratch creation (`create`) — and the source plan's data is then
   * mapped in element-by-element (unique elements by presence, non-unique by
   * position, tabular data by column label). This lets users copy across
   * template generations, including from legacy pre-template plans.
   *
   * Runs the same pre-checks and side effects as `create` (entity resolution,
   * creatability, entity-scope permission, `has_an_op_plan` flag, dashboard
   * refresh, audit log) — the legacy clone path ran none of these.
   */
  async createOpPlanFromCopy(id: string, year: number, user: User) {
    const opOriginal = await this.getOPById(id);
    if (!opOriginal) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    const { entityId, entityType } = opOriginal;
    const allowedYears = this.getAllowedOpYears();
    if (!allowedYears.includes(year)) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_YEAR_NOT_ALLOWED,
      );
    }
    // AOP-6910 AC 10.a.vi — same restriction on the duplicate-into-year path.
    await this.assertPastYearAllowedForEntity(entityType, entityId, year);
    const existingOPYears = await this.getExistingOPYearsAcrossChain(
      entityId,
      entityType,
    );
    if (existingOPYears.includes(year)) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS,
      );
    }

    // Parity with create(): resolve the entity, enforce creatability and the
    // service-layer entity-scope permission (guard-level CASL alone is not
    // sufficient for OP mutations).
    const opPlanEntity = await this.getOpPlanEntity(entityType, entityId);
    if (!opPlanEntity.canHasAnOpPlan) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_CAN_NOT_BE_CREATED,
      );
    }
    await this.checkOPermissions(
      user,
      entityId,
      entityType,
      EPermissionAction.CREATE_OP_PLAN,
      year,
    );

    // Target structure always comes from the target year's published template.
    const template =
      await this.opPlanTemplateRepository.findPublishedByYear(year);
    if (!template) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.NO_PUBLISHED_TEMPLATE_FOR_YEAR,
      );
    }

    const workPrograms = await this.workProgramService.findMany();
    if (!workPrograms || workPrograms.length < 12) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.WORK_PROGRAMS_NOT_FOUND,
      );
    }
    workPrograms.forEach((workProgram) => {
      if (!workProgram.name || !workProgram.id) {
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WORK_PROGRAMS_NOT_FOUND,
        );
      }
    });

    const isSubsidiary = entityType === EOperationPlanEntityType.SUBSIDIARY;

    // Materialize the target template — same chain as create() — then map the
    // source data into the materialized sections.
    const assignedShortNamesByPillarUid =
      await this.buildAssignedShortNamesByPillar(template);
    const materialized = materializeTemplate(
      template as unknown as MaterializationTemplate,
      {
        id: entityId,
        fullName: opPlanEntity.fullName,
        shortName: opPlanEntity.shortName,
      },
      year,
      entityType,
      this.resolveEntityTypeLabel(opPlanEntity, entityType),
      workPrograms,
      assignedShortNamesByPillarUid,
    );

    const targetRef = buildTemplateStructureReference(
      template as unknown as MaterializationTemplate,
      isSubsidiary,
    );

    // Source structure reference: the source's own template (any status), the
    // frozen legacy structure for pre-template plans, or null when a
    // template-era source's template document is missing (defensive — a
    // referenced template can be neither deleted nor unpublished).
    const sourceObject = opOriginal.toObject?.() ?? opOriginal;
    const sourceSections = sourceObject.sections ?? {};
    let sourceRef: TStructureReference | null;
    if (opOriginal.templateId) {
      const sourceTemplate = await this.opPlanTemplateRepository.findById(
        opOriginal.templateId,
      );
      if (sourceTemplate) {
        sourceRef = buildTemplateStructureReference(
          sourceTemplate as unknown as MaterializationTemplate,
          isSubsidiary,
        );
      } else {
        sourceRef = null;
        this.logger.warn('COPY_SOURCE_TEMPLATE_MISSING', {
          sourceOpId: id,
          sourceTemplateId: opOriginal.templateId,
        });
      }
    } else {
      sourceRef = LEGACY_STRUCTURE_REFERENCE;
    }

    // Actualize the source manpower rows (drop dead units / job titles) before
    // mapping them into the target manpower section.
    const sourceManpower =
      (getManpowerSection(sourceSections)?.section?.manpower as
        | Manpower[]
        | undefined) ?? [];
    const actualizedManpower = await this.actualizeManpowerRows(sourceManpower);

    mapCopiedPlanData({
      targetSections: materialized.sections,
      targetRef,
      sourceSections,
      sourceRef,
      actualizedManpower: actualizedManpower as unknown as Record<
        string,
        unknown
      >[],
    });

    // Re-stamp uids: the mapper recreates user-added content entries and copies
    // table/manpower rows with their uids stripped (idempotent for the
    // already-stamped materialized structure).
    assignSectionUids(materialized.sections);
    assignSectionIdentity(materialized.sections);

    const result = await this.operationPlanRepository.create({
      entityType,
      entityId,
      year,
      status: EOperationPlanStatus.DRAFT,
      createdByUser: user.id,
      templateId: template.id,
      legacyOpPlan: false,
      title: materialized.title,
      sections: materialized.sections,
    });

    await this.changeHasOpFlag(entityType, entityId, true);

    try {
      await this.updateDashBoardData();
    } catch (error) {
      this.logger.error('Error updating dashboard data:', error);
    }

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logCreate({
        entityType: EAuditEntity.OP_PLAN,
        entityId: result._id?.toString?.() ?? '',
        entityName: result.title ?? `OP Plan ${year}`,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.opAuditMetadata({
          entityType,
          entityId,
          _id: result._id,
        }),
        snapshot: {
          entityType,
          entityId,
          year,
          status: EOperationPlanStatus.DRAFT,
          opPlanTitle: result.title ?? `OP Plan ${year}`,
        },
      });
    }

    // Parity with create(): `getOPById` reads through a `.lean()` query, so the
    // document carries only `_id`. The clients navigate to the new plan by the
    // canonical `id` field the rest of the OP API exposes (create, list), so map
    // it here — without it the caller has no id to open the new plan with
    // (AOP-6962).
    const fullOPCopy = await this.getOPById(result._id);
    return {
      ...fullOPCopy,
      id: fullOPCopy._id,
    };
  }

  /**
   * Drops manpower rows whose Unit no longer exists, and — on surviving rows —
   * staff entries whose job title no longer exists, keeping a row only if some
   * staff remain (AOP-1214 behaviour, preserved for the copy flow). Extracted
   * from the legacy clone path so the pure copy mapper stays free of I/O.
   */
  private async actualizeManpowerRows(rows: Manpower[]): Promise<Manpower[]> {
    if (!rows?.length) {
      return [];
    }

    const withLiveUnits: Manpower[] = [];
    for (const manpower of rows) {
      if (await this.isUnitPresent(manpower.unit.id)) {
        withLiveUnits.push(manpower);
      }
    }

    const actualized: Manpower[] = [];
    for (const manpower of withLiveUnits) {
      const filteredCurrentStaff: ManpowerStaff[] = [];
      for (const staff of manpower.currentStaff) {
        if (await this.isJobTitlePresent(staff.jobTitle.id)) {
          filteredCurrentStaff.push(staff);
        }
      }

      const filteredRequiredStaff: ManpowerStaff[] = [];
      for (const staff of manpower.requiredStaff) {
        if (await this.isJobTitlePresent(staff.jobTitle.id)) {
          filteredRequiredStaff.push(staff);
        }
      }

      if (filteredCurrentStaff.length || filteredRequiredStaff.length) {
        actualized.push({
          ...manpower,
          currentStaff: filteredCurrentStaff as Manpower['currentStaff'],
          requiredStaff: filteredRequiredStaff as Manpower['requiredStaff'],
        });
      }
    }

    return actualized;
  }

  async isUnitPresent(id: number): Promise<boolean> {
    const unit = await this.unitService.findById(id);
    if (!unit) {
      return false;
    }
    return true;
  }

  async isJobTitlePresent(id: number): Promise<boolean> {
    const jobTitle = await this.jobTitleService.findOne(id);
    if (!jobTitle) {
      return false;
    }
    return true;
  }

  /**
   * The legacy hardcoded copy-title builder. AOP-6775 made copy template-driven
   * (title now comes from `materializeTemplate`), so this is **unreachable from
   * `createOpPlanFromCopy`** — retained (not deleted) for the Phase 9
   * retrofit-deletion story, mirroring `getOpPlanPreFilledFields`.
   */
  async getTitleForOP(op: OperationPlan, year: number) {
    const entityType = op.entityType;
    let shortName = '';
    let fullName = '';
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT: {
        const department = await this.departmentService.findById(op.entityId);
        if (!department) {
          throw new NotFoundException(
            OPERATION_PLAN_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
          );
        }
        shortName = department.shortName;
        fullName = department.fullName;
        break;
      }
      case EOperationPlanEntityType.DIVISION: {
        const division = await this.divisionService.findById(op.entityId);
        if (!division) {
          throw new NotFoundException(
            OPERATION_PLAN_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
          );
        }
        shortName = division.shortName;
        fullName = division.fullName;
        break;
      }
      case EOperationPlanEntityType.SUBSIDIARY: {
        const subsidiary = await this.subsidiaryService.findById(op.entityId);
        if (!subsidiary) {
          throw new NotFoundException(
            OPERATION_PLAN_ERROR_VOCABULARY.SUBSIDIARY_NOT_FOUND,
          );
        }
        shortName = subsidiary.shortName;
        fullName = subsidiary.fullName;
        break;
      }
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.INVALID_ENTITY_TYPE,
        );
    }

    const result = `${fullName} ${entityType} (${shortName}) ${year} Operational Plan`;
    const sectionFourTitle = `${shortName}'s Operational Plan for ${year}`;
    return {
      result,
      sectionFourTitle,
    };
  }

  async getAlteredStatusByOpPlan(opplanId: string) {
    const altered = await this.operationalPlanReviewRepository.findAll(null, {
      documentId: opplanId,
      isClosed: false,
      status: EOperationalPlanReviewStatus.ALTERED,
    });
    if (!altered.length) return false;
    else return true;
  }

  async isRecallAvailible(opplanId: string, user: User) {
    const callbackStatus = await this.operationalPlanReviewRepository.findAll(
      null,
      {
        documentId: opplanId,
        isClosed: false,
        status: EOperationalPlanReviewStatus.PENDING,
      },
    );
    if (!callbackStatus.length) return false;
    const isAllowed =
      await this.operationalPlanReviewService.checkIfUserCanRecallOp(
        callbackStatus[0],
        user,
      );
    return isAllowed;
  }

  async standardUserCreateOPLogic(role: UserRole, year: number) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT: {
          const {
            hasAnOpPlan: departmentHasAnOp,
            divisionId,
            canHasAnOpPlan,
          } = await this.departmentService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );
          const departmentAllowedYearsToCreateOP =
            await this.getAllowedOpYearsByEntityIdAndType(
              { entityId: assignment.entityId },
              { entityType: EOperationPlanEntityType.DEPARTMENT },
            );

          if (departmentAllowedYearsToCreateOP.length > 0 && canHasAnOpPlan) {
            departmentIds.push(assignment.entityId);
          } else {
            const { canHasAnOpPlan: divisionCanHasAnOpPlan } =
              await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

            const divisionAllowedYearsToCreateOP =
              await this.getAllowedOpYearsByEntityIdAndType(
                { entityId: divisionId },
                { entityType: EOperationPlanEntityType.DIVISION },
              );

            if (
              divisionAllowedYearsToCreateOP.length > 0 &&
              divisionCanHasAnOpPlan &&
              !departmentHasAnOp
            ) {
              divisionIds.push(divisionId);
            }
          }

          break;
        }
        case EUserAssignment.DIVISION: {
          const {
            hasAnOpPlan: divisionHasOP,
            canHasAnOpPlan: divisionCanHasOP,
          } = await this.divisionService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );
          const divisionAllowedYearsToCreateOP =
            await this.getAllowedOpYearsByEntityIdAndType(
              { entityId: assignment.entityId },
              { entityType: EOperationPlanEntityType.DIVISION },
            );

          if (
            (!divisionHasOP || divisionAllowedYearsToCreateOP.length > 0) &&
            divisionCanHasOP
          ) {
            divisionIds.push(assignment.entityId);
          }
          break;
        }
        case EUserAssignment.SUBSIDIARY: {
          const {
            hasAnOpPlan: subsidiaryHasOP,
            canHasAnOpPlan: subsidiaryCanHasOP,
          } = await this.subsidiaryService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );
          const subsidiaryAllowedYearsToCreateOP =
            await this.getAllowedOpYearsByEntityIdAndType(
              { entityId: assignment.entityId },
              { entityType: EOperationPlanEntityType.SUBSIDIARY },
            );

          if (
            (!subsidiaryHasOP || subsidiaryAllowedYearsToCreateOP.length > 0) &&
            subsidiaryCanHasOP
          ) {
            subsidiaryIds.push(assignment.entityId);
          }
          break;
        }
        case EUserAssignment.CLUSTER:
          break;
      }
    }

    return {
      canManipulateDiv: divisionIds,
      canManipulateDep: departmentIds,
      canManipulateSubsidiary: subsidiaryIds,
    };
  }

  async standardUserSendOPToReviewLogic(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT:
          const { hasAnOpPlan, divisionId } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (hasAnOpPlan) {
            // Check for OP Plans that can be sent for review (DRAFT or DEPARTMENT_REVIEW for recall)
            const op = await this.getOPByStatusesAndEntityId(
              [
                EOperationPlanStatus.DRAFT,
                EOperationPlanStatus.DEPARTMENT_REVIEW,
              ],
              assignment.entityId,
              EOperationPlanEntityType.DEPARTMENT,
            );

            if (op) {
              departmentIds.push(assignment.entityId);
            }
          } else {
            const { hasAnOpPlan: divisionHasOP } =
              await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

            if (divisionHasOP) {
              // Check for OP Plans that can be sent for review (DRAFT or DIVISION_REVIEW for recall)
              const op = await this.getOPByStatusesAndEntityId(
                [
                  EOperationPlanStatus.DRAFT,
                  EOperationPlanStatus.DIVISION_REVIEW,
                ],
                divisionId,
                EOperationPlanEntityType.DIVISION,
              );

              if (op) {
                divisionIds.push(divisionId);
              }
            }
          }
          break;
        case EUserAssignment.DIVISION:
          const { hasAnOpPlan: divisionHasOP } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (divisionHasOP) {
            // Check for OP Plans that can be sent for review (DRAFT or DIVISION_REVIEW for recall)
            const op = await this.getOPByStatusesAndEntityId(
              [
                EOperationPlanStatus.DRAFT,
                EOperationPlanStatus.DIVISION_REVIEW,
              ],
              assignment.entityId,
              EOperationPlanEntityType.DIVISION,
            );

            if (op) {
              divisionIds.push(assignment.entityId);
            }
          }
          break;
        case EUserAssignment.SUBSIDIARY:
          const { hasAnOpPlan: subsidiaryHasOP } =
            await this.subsidiaryService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (subsidiaryHasOP) {
            const op = await this.getOPByStatusesAndEntityId(
              [
                EOperationPlanStatus.DRAFT,
                EOperationPlanStatus.SUBSIDIARY_REVIEW,
              ],
              assignment.entityId,
              EOperationPlanEntityType.SUBSIDIARY,
            );

            if (op) {
              subsidiaryIds.push(assignment.entityId);
            }
          }
          break;
        case EUserAssignment.CLUSTER:
          break;
      }
    }

    return {
      canSendToReviewDiv: divisionIds,
      canSendToReviewDep: departmentIds,
      canSendToReviewSubsidiary: subsidiaryIds,
    };
  }

  async sendExecutiveReviewLogic(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT:
          const { hasAnOpPlan, divisionId } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (hasAnOpPlan) {
            const op = await this.getOPByStatusAndEntityId(
              EOperationPlanStatus.CLEARED,
              assignment.entityId,
              EOperationPlanEntityType.DEPARTMENT,
            );

            if (op) {
              departmentIds.push(assignment.entityId);
            }
          } else {
            const { hasAnOpPlan: divisionHasOP } =
              await this.divisionService.getHasAnOpPlanColumnValue(divisionId);

            if (divisionHasOP) {
              const op = await this.getOPByStatusAndEntityId(
                EOperationPlanStatus.CLEARED,
                divisionId,
                EOperationPlanEntityType.DIVISION,
              );

              if (op) {
                divisionIds.push(divisionId);
              }
            }
          }
          break;
        case EUserAssignment.DIVISION:
          const { hasAnOpPlan: divisionHasOP } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (divisionHasOP) {
            const op = await this.getOPByStatusAndEntityId(
              EOperationPlanStatus.CLEARED,
              assignment.entityId,
              EOperationPlanEntityType.DIVISION,
            );

            if (op) {
              divisionIds.push(assignment.entityId);
            }
          }

          const childrenDepartments =
            await this.departmentService.getDepartmentIdsByDivisionIdsArr([
              assignment.entityId,
            ]);
          await Promise.all(
            childrenDepartments.map(async (departmentId) => {
              const { hasAnOpPlan } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  departmentId,
                );

              if (hasAnOpPlan) {
                const op = await this.getOPByStatusAndEntityId(
                  EOperationPlanStatus.CLEARED,
                  departmentId,
                  EOperationPlanEntityType.DEPARTMENT,
                );

                if (op) {
                  departmentIds.push(departmentId);
                }
              }
            }),
          );
          break;
        case EUserAssignment.SUBSIDIARY:
          const { hasAnOpPlan: subsidiaryHasOP } =
            await this.subsidiaryService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (subsidiaryHasOP) {
            const op = await this.getOPByStatusAndEntityId(
              EOperationPlanStatus.CLEARED,
              assignment.entityId,
              EOperationPlanEntityType.SUBSIDIARY,
            );

            if (op) {
              subsidiaryIds.push(assignment.entityId);
            }
          }
          break;
        case EUserAssignment.CLUSTER:
          break;
      }
    }

    return {
      canSendToReviewDiv: divisionIds,
      canSendToReviewDep: departmentIds,
      canSendToReviewSubsidiary: subsidiaryIds,
    };
  }

  async standardUserUpdateOPLogic(
    role: UserRole,
    hasOpFlacCheckNeeded: boolean,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT:
          const { hasAnOpPlan, divisionId } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          let hasDivisionOP = false;

          if (hasAnOpPlan) {
            const draftDepartmentOP =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                [assignment.entityId],
                EOperationPlanEntityType.DEPARTMENT,
                [EOperationPlanStatus.DRAFT],
              );

            if (draftDepartmentOP && draftDepartmentOP.length) {
              departmentIds.push(assignment.entityId);
            }
          } else {
            const draftDivisionOP =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                [divisionId],
                EOperationPlanEntityType.DIVISION,
                [EOperationPlanStatus.DRAFT],
              );

            if (draftDivisionOP && draftDivisionOP.length) {
              hasDivisionOP = true;
              divisionIds.push(divisionId);
            }
          }

          if (!hasOpFlacCheckNeeded && !hasAnOpPlan) {
            departmentIds.push(assignment.entityId);
          }

          if (!hasOpFlacCheckNeeded && !hasDivisionOP) {
            divisionIds.push(divisionId);
          }

          break;
        case EUserAssignment.DIVISION:
          const { hasAnOpPlan: divisionHasAnOpPlan } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (divisionHasAnOpPlan) {
            const draftDivisionOP =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                [assignment.entityId],
                EOperationPlanEntityType.DIVISION,
                [EOperationPlanStatus.DRAFT],
              );

            if (draftDivisionOP && draftDivisionOP.length) {
              divisionIds.push(assignment.entityId);
            }
          }
          break;
        case EUserAssignment.SUBSIDIARY:
          const { hasAnOpPlan: subsidiaryHasAnOpPlan } =
            await this.subsidiaryService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );

          if (subsidiaryHasAnOpPlan) {
            const draftSubsidiaryOP =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                [assignment.entityId],
                EOperationPlanEntityType.SUBSIDIARY,
                [EOperationPlanStatus.DRAFT],
              );

            if (draftSubsidiaryOP && draftSubsidiaryOP.length) {
              subsidiaryIds.push(assignment.entityId);
            }
          }
          break;
        default:
          break;
      }
    }

    return {
      canUpdateDiv: divisionIds,
      canUpdateDep: departmentIds,
      canUpdateSubsidiary: subsidiaryIds,
    };
  }

  async standardUserCommentOPLogic(role: UserRole) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DEPARTMENT: {
          const { hasAnOpPlan, divisionId } =
            await this.departmentService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );
          if (hasAnOpPlan) {
            departmentIds.push(assignment.entityId);
          } else {
            divisionIds.push(divisionId);
          }
          break;
        }
        case EUserAssignment.DIVISION: {
          const { hasAnOpPlan } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );
          if (hasAnOpPlan) {
            divisionIds.push(assignment.entityId);
          }
          break;
        }
        case EUserAssignment.SUBSIDIARY: {
          const { hasAnOpPlan } =
            await this.subsidiaryService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );
          if (hasAnOpPlan) {
            subsidiaryIds.push(assignment.entityId);
          }
          break;
        }
        default:
          break;
      }
    }

    return {
      canCommentDiv: divisionIds,
      canCommentDep: departmentIds,
      canCommentSubsidiary: subsidiaryIds,
    };
  }

  // PLATFORM ADMINISTRATOR REVIEW LOGIC (only entities PA is assigned to)
  private async getPAReviewEntityIds(role: UserRole): Promise<{
    departmentIds: number[];
    divisionIds: number[];
    subsidiaryIds: number[];
  }> {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    for (const assignment of role.roleAssignments) {
      if (assignment.entityType === EUserAssignment.DEPARTMENT) {
        const { hasAnOpPlan, divisionId } =
          await this.departmentService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

        if (hasAnOpPlan) {
          const reviewOPs =
            await this.operationPlanRepository.getOPbyEntityEndStatuses(
              [assignment.entityId],
              EOperationPlanEntityType.DEPARTMENT,
              [EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW],
            );
          if (reviewOPs?.length) {
            departmentIds.push(assignment.entityId);
          }
        } else {
          const reviewOPs =
            await this.operationPlanRepository.getOPbyEntityEndStatuses(
              [divisionId],
              EOperationPlanEntityType.DIVISION,
              [EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW],
            );
          if (reviewOPs?.length) {
            divisionIds.push(divisionId);
          }
        }
      } else if (assignment.entityType === EUserAssignment.DIVISION) {
        const { hasAnOpPlan } =
          await this.divisionService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

        if (hasAnOpPlan) {
          const reviewOPs =
            await this.operationPlanRepository.getOPbyEntityEndStatuses(
              [assignment.entityId],
              EOperationPlanEntityType.DIVISION,
              [EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW],
            );
          if (reviewOPs?.length) {
            divisionIds.push(assignment.entityId);
          }
        }
      } else if (assignment.entityType === EUserAssignment.SUBSIDIARY) {
        const { hasAnOpPlan } =
          await this.subsidiaryService.getHasAnOpPlanColumnValue(
            assignment.entityId,
          );

        if (hasAnOpPlan) {
          const reviewOPs =
            await this.operationPlanRepository.getOPbyEntityEndStatuses(
              [assignment.entityId],
              EOperationPlanEntityType.SUBSIDIARY,
              [EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW],
            );
          if (reviewOPs?.length) {
            subsidiaryIds.push(assignment.entityId);
          }
        }
      }
    }

    return { departmentIds, divisionIds, subsidiaryIds };
  }

  // HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT && DEPARTMENT_ADMINISTRATOR && PERSONAL_ASSISTANT_IN_DEPARTMENT
  async roleGroupOnePermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
    year?: number,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    switch (action) {
      case EPermissionAction.REQUEST_DOCUMENT_REVIEW:
        const { canSendToReviewDiv, canSendToReviewDep } =
          await this.standardUserSendOPToReviewLogic(role);

        if (canSendToReviewDiv.length) {
          divisionIds.push(...canSendToReviewDiv);
        }

        if (canSendToReviewDep.length) {
          departmentIds.push(...canSendToReviewDep);
        }

        break;
      case EPermissionAction.REQUEST_EXECUTIVE_REVIEW:
        const {
          canSendToReviewDiv: canRequestExecutiveDiv,
          canSendToReviewDep: canRequestExecutiveDep,
        } = await this.sendExecutiveReviewLogic(role);

        if (canRequestExecutiveDiv.length) {
          divisionIds.push(...canRequestExecutiveDiv);
        }

        if (canRequestExecutiveDep.length) {
          departmentIds.push(...canRequestExecutiveDep);
        }

        break;

      case EPermissionAction.CREATE_OP_PLAN:
        const { canManipulateDiv, canManipulateDep } =
          await this.standardUserCreateOPLogic(role, year);

        if (canManipulateDiv.length) {
          divisionIds.push(...canManipulateDiv);
        }

        if (canManipulateDep.length) {
          departmentIds.push(...canManipulateDep);
        }
        break;
      case EPermissionAction.COMMENT_OP_PLAN:
      case EPermissionAction.VIEW_OP_PLAN:
        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DEPARTMENT:
              const { hasAnOpPlan, divisionId, canHasAnOpPlan } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              if (hasAnOpPlan || canHasAnOpPlan) {
                departmentIds.push(assignment.entityId);
              } else {
                divisionIds.push(divisionId);
              }
              break;
            default:
              break;
          }
        }
        break;
      case EPermissionAction.UPDATE_OP_PLAN:
        const opPlanStatuses =
          role.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT
            ? [
                EOperationPlanStatus.DRAFT,
                EOperationPlanStatus.DEPARTMENT_REVIEW,
              ]
            : [EOperationPlanStatus.DRAFT];

        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DEPARTMENT:
              const { hasAnOpPlan, divisionId } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              let hasDivisionOP = false;

              if (hasAnOpPlan) {
                const draftDepartmentOP =
                  await this.operationPlanRepository.getOPbyEntityEndStatuses(
                    [assignment.entityId],
                    EOperationPlanEntityType.DEPARTMENT,
                    opPlanStatuses,
                  );

                if (draftDepartmentOP && draftDepartmentOP.length) {
                  departmentIds.push(assignment.entityId);
                }
              } else {
                const draftDivisionOP =
                  await this.operationPlanRepository.getOPbyEntityEndStatuses(
                    [divisionId],
                    EOperationPlanEntityType.DIVISION,
                    opPlanStatuses,
                  );

                if (draftDivisionOP && draftDivisionOP.length) {
                  hasDivisionOP = true;
                  divisionIds.push(divisionId);
                }
              }

              if (!hasOpFlacCheckNeeded && !hasAnOpPlan) {
                departmentIds.push(assignment.entityId);
              }

              if (!hasOpFlacCheckNeeded && !hasDivisionOP) {
                divisionIds.push(divisionId);
              }

              break;
            default:
              break;
          }
        }
        break;
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  // ERole.MANAGING_DIRECTOR && DIVISION_ADMINISTRATOR
  async roleGroupTwoUpdatePermissions(
    role: UserRole,
    hasOpFlacCheckNeeded = true,
  ) {
    const updateDivisionIds: number[] = [];
    const updateDepartmentIds: number[] = [];

    const opPlanStatuses =
      role.role === ERole.MANAGING_DIRECTOR
        ? [EOperationPlanStatus.DRAFT, EOperationPlanStatus.DIVISION_REVIEW]
        : [EOperationPlanStatus.DRAFT];

    for (const assignment of role.roleAssignments) {
      switch (assignment.entityType) {
        case EUserAssignment.DIVISION:
          const { departments } =
            await this.divisionService.getHasAnOpPlanColumnValue(
              assignment.entityId,
            );
          const draftDivisionOP =
            await this.operationPlanRepository.getOPbyEntityEndStatuses(
              [assignment.entityId],
              EOperationPlanEntityType.DIVISION,
              opPlanStatuses,
            );

          if (
            (draftDivisionOP && draftDivisionOP.length) ||
            !hasOpFlacCheckNeeded
          ) {
            updateDivisionIds.push(assignment.entityId);
          }

          if (
            departments &&
            departments.length &&
            role.role !== ERole.DEPARTMENT_ADMINISTRATOR
          ) {
            const departmentIdsFromDb = departments.map(
              (department) => department.id,
            );

            const draftDepartmentOPs =
              await this.operationPlanRepository.getOPbyEntityEndStatuses(
                departmentIdsFromDb,
                EOperationPlanEntityType.DEPARTMENT,
                role.role === ERole.MANAGING_DIRECTOR
                  ? [EOperationPlanStatus.DIVISION_REVIEW]
                  : [EOperationPlanStatus.DRAFT],
              );

            if (!hasOpFlacCheckNeeded) {
              updateDepartmentIds.push(...departmentIdsFromDb);
            }

            if (draftDepartmentOPs && draftDepartmentOPs.length) {
              draftDepartmentOPs.forEach((op) =>
                updateDepartmentIds.push(op.entityId),
              );
            }
          }
          break;
        default:
          break;
      }
    }

    return {
      updateDivisionIds,
      updateDepartmentIds,
    };
  }

  // ERole.MANAGING_DIRECTOR && DIVISION_ADMINISTRATOR && PERSONAL_ASSISTANT_IN_DIVISION
  async roleGroupTwoPermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
    year?: number,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];

    switch (action) {
      case EPermissionAction.REQUEST_DOCUMENT_REVIEW:
        const {
          canSendToReviewDiv: canSendDivReview,
          canSendToReviewDep: canSendDepReview,
        } = await this.standardUserSendOPToReviewLogic(role);

        if (canSendDivReview.length) {
          divisionIds.push(...canSendDivReview);
        }

        if (canSendDepReview.length) {
          departmentIds.push(...canSendDepReview);
        }

        break;
      case EPermissionAction.CREATE_OP_PLAN:
        const { canManipulateDiv, canManipulateDep } =
          await this.standardUserCreateOPLogic(role, year);

        if (canManipulateDiv.length) {
          divisionIds.push(...canManipulateDiv);
        }

        if (canManipulateDep.length) {
          departmentIds.push(...canManipulateDep);
        }

        break;

      case EPermissionAction.REQUEST_EXECUTIVE_REVIEW:
        const { canSendToReviewDiv, canSendToReviewDep } =
          await this.sendExecutiveReviewLogic(role);

        if (canSendToReviewDiv.length) {
          divisionIds.push(...canSendToReviewDiv);
        }

        if (canSendToReviewDep.length) {
          departmentIds.push(...canSendToReviewDep);
        }

        break;
      case EPermissionAction.COMMENT_OP_PLAN:
      case EPermissionAction.VIEW_OP_PLAN:
        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DIVISION:
              const { departments } =
                await this.divisionService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );
              divisionIds.push(assignment.entityId);

              if (departments && departments.length) {
                departments.forEach((department) => {
                  departmentIds.push(department.id);
                });
              }
              break;
            default:
              break;
          }
        }
        break;
      case EPermissionAction.UPDATE_OP_PLAN:
        const { updateDivisionIds, updateDepartmentIds } =
          await this.roleGroupTwoUpdatePermissions(role, hasOpFlacCheckNeeded);

        departmentIds.push(...updateDepartmentIds);
        divisionIds.push(...updateDivisionIds);
        break;
    }

    return {
      divisionIds,
      departmentIds,
    };
  }

  // ERole.PLATFORM_ADMINISTRATOR && ERole.EXECUTIVE && ERole.DELEGATED_AUTHORITY
  async roleGroupThreePermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
    year?: number,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    switch (action) {
      case EPermissionAction.VIEW_OP_PLAN:
        const {
          divisionIds: opDivisionIds,
          departmentIds: opDepartmentIds,
          subsidiaryIds: opSubsidiaryIds,
        } = await this.getOPEntityIds();

        if (opDivisionIds && opDivisionIds.length) {
          divisionIds.push(...opDivisionIds);
        }

        if (opDepartmentIds && opDepartmentIds.length) {
          departmentIds.push(...opDepartmentIds);
        }

        if (opSubsidiaryIds && opSubsidiaryIds.length) {
          subsidiaryIds.push(...opSubsidiaryIds);
        }
        break;
      case EPermissionAction.UPDATE_OP_PLAN:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }

        const { canUpdateDep, canUpdateDiv, canUpdateSubsidiary } =
          await this.standardUserUpdateOPLogic(role, hasOpFlacCheckNeeded);

        if (canUpdateDiv.length) {
          divisionIds.push(...canUpdateDiv);
        }
        if (canUpdateDep.length) {
          departmentIds.push(...canUpdateDep);
        }
        if (canUpdateSubsidiary.length) {
          subsidiaryIds.push(...canUpdateSubsidiary);
        }

        const paReviewIds = await this.getPAReviewEntityIds(role);
        departmentIds.push(...paReviewIds.departmentIds);
        divisionIds.push(...paReviewIds.divisionIds);
        subsidiaryIds.push(...paReviewIds.subsidiaryIds);

        break;
      case EPermissionAction.COMMENT_OP_PLAN:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }

        const { canCommentDep, canCommentDiv, canCommentSubsidiary } =
          await this.standardUserCommentOPLogic(role);

        if (canCommentDiv.length) {
          divisionIds.push(...canCommentDiv);
        }
        if (canCommentDep.length) {
          departmentIds.push(...canCommentDep);
        }
        if (canCommentSubsidiary.length) {
          subsidiaryIds.push(...canCommentSubsidiary);
        }

        break;
      case EPermissionAction.CREATE_OP_PLAN:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }

        const { canManipulateDiv, canManipulateDep, canManipulateSubsidiary } =
          await this.standardUserCreateOPLogic(role, year);

        if (canManipulateDiv.length) {
          divisionIds.push(...canManipulateDiv);
        }
        if (canManipulateDep.length) {
          departmentIds.push(...canManipulateDep);
        }
        if (canManipulateSubsidiary.length) {
          subsidiaryIds.push(...canManipulateSubsidiary);
        }

        break;
      case EPermissionAction.REQUEST_DOCUMENT_REVIEW:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }
        const {
          canSendToReviewDiv: platformAdminDocReviewDivIds,
          canSendToReviewDep: platformAdminDocReviewDepIds,
          canSendToReviewSubsidiary: platformAdminDocReviewSubIds,
        } = await this.standardUserSendOPToReviewLogic(role);

        if (platformAdminDocReviewDivIds.length) {
          divisionIds.push(...platformAdminDocReviewDivIds);
        }
        if (platformAdminDocReviewDepIds.length) {
          departmentIds.push(...platformAdminDocReviewDepIds);
        }
        if (platformAdminDocReviewSubIds?.length) {
          subsidiaryIds.push(...platformAdminDocReviewSubIds);
        }
        break;
      case EPermissionAction.REQUEST_EXECUTIVE_REVIEW:
        if (role.role !== ERole.PLATFORM_ADMINISTRATOR) {
          break;
        }
        const {
          divisionIds: allDivisionsIds,
          departmentIds: allDepartmentsIds,
          subsidiaryIds: allSubsidiaryIds,
        } = await this.getOPEntityIds();

        if (allDivisionsIds.length) {
          divisionIds.push(...allDivisionsIds);
        }

        if (allDepartmentsIds.length) {
          departmentIds.push(...allDepartmentsIds);
        }

        if (allSubsidiaryIds?.length) {
          subsidiaryIds.push(...allSubsidiaryIds);
        }

        break;
      default:
        break;
    }

    return {
      divisionIds,
      departmentIds,
      subsidiaryIds,
    };
  }

  // ERole.STANDARD_USER
  async roleGroupFourPermissions(
    action: EPermissionAction,
    role: UserRole,
    hasOpFlacCheckNeeded = true,
    year?: number,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    switch (action) {
      case EPermissionAction.VIEW_OP_PLAN:
        for (const assignment of role.roleAssignments) {
          switch (assignment.entityType) {
            case EUserAssignment.DEPARTMENT:
              const { hasAnOpPlan, divisionId, canHasAnOpPlan } =
                await this.departmentService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              if (hasAnOpPlan || canHasAnOpPlan) {
                departmentIds.push(assignment.entityId);
              } else {
                const { hasAnOpPlan: divisionHasOP } =
                  await this.divisionService.getHasAnOpPlanColumnValue(
                    divisionId,
                  );

                if (divisionHasOP) {
                  divisionIds.push(divisionId);
                }
              }
              break;
            case EUserAssignment.DIVISION:
              const { hasAnOpPlan: divisionHasOP } =
                await this.divisionService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              if (divisionHasOP) {
                divisionIds.push(assignment.entityId);
              }
              break;
            case EUserAssignment.SUBSIDIARY:
              const { hasAnOpPlan: subsidiaryHasOP } =
                await this.subsidiaryService.getHasAnOpPlanColumnValue(
                  assignment.entityId,
                );

              if (subsidiaryHasOP) {
                subsidiaryIds.push(assignment.entityId);
              }
              break;
            case EUserAssignment.CLUSTER:
              break;
          }
        }
        break;
    }

    return {
      divisionIds,
      departmentIds,
      subsidiaryIds,
    };
  }

  // ERole.SUBSIDIARY_CEO && ERole.SUBSIDIARY_ADMINISTRATOR
  async roleGroupSubsidiaryPermissions(
    action: EPermissionAction,
    role: UserRole,
    _hasOpFlacCheckNeeded = true,
    year?: number,
  ) {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];

    switch (action) {
      case EPermissionAction.VIEW_OP_PLAN:
        for (const assignment of role.roleAssignments) {
          if (assignment.entityType === EUserAssignment.SUBSIDIARY) {
            const { hasAnOpPlan: subsidiaryHasOP } =
              await this.subsidiaryService.getHasAnOpPlanColumnValue(
                assignment.entityId,
              );
            if (subsidiaryHasOP) {
              subsidiaryIds.push(assignment.entityId);
            }
          }
        }
        break;
      case EPermissionAction.REQUEST_DOCUMENT_REVIEW: {
        const { canSendToReviewSubsidiary } =
          await this.standardUserSendOPToReviewLogic(role);
        if (canSendToReviewSubsidiary?.length) {
          subsidiaryIds.push(...canSendToReviewSubsidiary);
        }
        break;
      }
      case EPermissionAction.REQUEST_EXECUTIVE_REVIEW: {
        const { canSendToReviewSubsidiary } =
          await this.sendExecutiveReviewLogic(role);
        if (canSendToReviewSubsidiary?.length) {
          subsidiaryIds.push(...canSendToReviewSubsidiary);
        }
        break;
      }
      case EPermissionAction.CREATE_OP_PLAN: {
        const { canManipulateSubsidiary } =
          await this.standardUserCreateOPLogic(role, year ?? 0);
        subsidiaryIds.push(...canManipulateSubsidiary);
        break;
      }
      case EPermissionAction.UPDATE_OP_PLAN: {
        const { canUpdateSubsidiary } = await this.standardUserUpdateOPLogic(
          role,
          _hasOpFlacCheckNeeded,
        );
        subsidiaryIds.push(...canUpdateSubsidiary);
        break;
      }
      case EPermissionAction.COMMENT_OP_PLAN: {
        const { canCommentSubsidiary } =
          await this.standardUserCommentOPLogic(role);
        subsidiaryIds.push(...canCommentSubsidiary);
        break;
      }
      default:
        break;
    }

    return {
      divisionIds,
      departmentIds,
      subsidiaryIds,
    };
  }

  async getOPEntityIds() {
    const divisionIds: number[] = [];
    const departmentIds: number[] = [];
    const subsidiaryIds: number[] = [];
    const opEntities = await this.operationPlanRepository.getAllOPEntities();

    opEntities.forEach((entity) => {
      switch (entity.entityType) {
        case EOperationPlanEntityType.DEPARTMENT:
          departmentIds.push(entity.entityId);
          break;
        case EOperationPlanEntityType.DIVISION:
          divisionIds.push(entity.entityId);
          break;
        case EOperationPlanEntityType.SUBSIDIARY:
          subsidiaryIds.push(entity.entityId);
          break;
        default:
          break;
      }
    });

    return {
      divisionIds,
      departmentIds,
      subsidiaryIds,
    };
  }

  /**
   * Expands a permitted-entity id set along conversion links so a user who can
   * access a live successor also sees its archived predecessor's plans, and
   * vice versa (AOP-4875 §2.6). Read-only access to archived entities is
   * enforced separately in `checkOPermissions`. Applied at the final id set of
   * BOTH permission resolvers so listing, detail and the objective/work-entity
   * sub-panels all inherit it in one place.
   */
  private async expandOPEntityIdsWithConversionLinks(
    ids: IOPEntityIds,
  ): Promise<IOPEntityIds> {
    // Nothing to expand from an empty dept/div scope (e.g. no-access or
    // subsidiary-only users) — skip the archived-link lookups on that hot path.
    if (!ids.departmentIds.length && !ids.divisionIds.length) {
      return ids;
    }

    const [archivedDepartments, archivedDivisions] = await Promise.all([
      this.departmentService.findArchivedConversionLinks(),
      this.divisionService.findArchivedConversionLinks(),
    ]);

    return expandArchivedConversionLinks(ids, {
      departmentToDivision: archivedDepartments.map((department) => ({
        departmentId: department.id,
        divisionId: department.convertedToDivisionId,
      })),
      divisionToDepartment: archivedDivisions.map((division) => ({
        divisionId: division.id,
        departmentId: division.convertedToDepartmentId,
      })),
    });
  }

  /**
   * AOP-4875 P4/P5 approval gate (OQ-9): reject a promote/demote while an OP
   * plan is not yet Cleared / Executive Review / Approved. Shared by both
   * conversion directions (Department and Division); archived plans do not gate
   * (see the repository query).
   *
   * `includePastYears` (AOP-6910 AC 2.b/3.a) widens the scan from
   * current-or-future to every year. It is a parameter rather than a hardcoded
   * widening because this method serves **both** directions: only the upgrade
   * (Department/Management Unit → Division) opts in; the P5 demotion keeps the
   * original current-or-future rule.
   */
  async assertEntityConvertible(
    entityType: EOperationPlanEntityType,
    entityId: number,
    includePastYears = false,
  ): Promise<void> {
    const plans =
      await this.operationPlanRepository.getPlanYearStatusesByEntity(
        entityType,
        entityId,
      );
    const blocking = findBlockingConversionPlans(
      plans,
      new Date().getFullYear(),
      includePastYears,
    );
    if (blocking.length) {
      throw new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
      );
    }
  }

  /**
   * The planning years an entity is covered for, **including** the years its
   * archived conversion predecessors hold. Consumed by the entity-conversion
   * upgrade preflight (AOP-6910 AC 4.a) across the module boundary — the
   * repository is not reachable from that module, so this is the exported read
   * path.
   *
   * Chain-aware on purpose: a department produced by a P5 demotion keeps its
   * history on the archived predecessor division, so a flat per-entity read
   * would report years as missing that the org unit demonstrably covers. This
   * matches the one-plan-per-year create rule, which spans the chain too.
   * Argument order mirrors `assertEntityConvertible` (entityType first).
   */
  async getOpPlanYearsAcrossConversionChain(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<number[]> {
    return this.getExistingOPYearsAcrossChain(entityId, entityType);
  }

  /**
   * OP years already covered by this entity AND every entity on its conversion
   * chain (AOP-4875 §2.6). The one-plan-per-year rule spans the chain: a
   * successor cannot create a plan for a year an archived predecessor already
   * has. For a never-converted entity this is just its own years.
   */
  private async getExistingOPYearsAcrossChain(
    entityId: number,
    entityType: EOperationPlanEntityType,
  ): Promise<number[]> {
    const seed: IOPEntityIds = {
      departmentIds: [],
      divisionIds: [],
      subsidiaryIds: [],
    };
    if (entityType === EOperationPlanEntityType.DEPARTMENT) {
      seed.departmentIds.push(entityId);
    } else if (entityType === EOperationPlanEntityType.DIVISION) {
      seed.divisionIds.push(entityId);
    } else {
      seed.subsidiaryIds.push(entityId);
    }

    const expanded = await this.expandOPEntityIdsWithConversionLinks(seed);

    const years = new Set<number>();
    const collect = async (
      ids: number[],
      type: EOperationPlanEntityType,
    ): Promise<void> => {
      for (const id of ids) {
        const entityYears =
          await this.operationPlanRepository.getOPYearsByEntity(id, type);
        entityYears.forEach((y) => years.add(y));
      }
    };
    await collect(expanded.departmentIds, EOperationPlanEntityType.DEPARTMENT);
    await collect(expanded.divisionIds, EOperationPlanEntityType.DIVISION);
    await collect(expanded.subsidiaryIds, EOperationPlanEntityType.SUBSIDIARY);

    return [...years];
  }

  async getUserOPPermissions(
    user: User,
    action: EPermissionAction,
    year?: number,
  ): Promise<IOPEntityIds> {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];
    for (const role of user.roles) {
      if (
        [
          ERole.PLATFORM_ADMINISTRATOR,
          ERole.EXECUTIVE,
          ERole.DELEGATED_AUTHORITY,
        ].includes(role.role)
      ) {
        const result = await this.roleGroupThreePermissions(
          action,
          role,
          true,
          year,
        );
        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
        subsidiaryIds.push(...(result.subsidiaryIds || []));
        // break;
      }

      const groupPermissions = {
        [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]:
          this.roleGroupOnePermissions,
        [ERole.DEPARTMENT_ADMINISTRATOR]: this.roleGroupOnePermissions,
        [ERole.MANAGING_DIRECTOR]: this.roleGroupTwoPermissions,
        [ERole.DIVISION_ADMINISTRATOR]: this.roleGroupTwoPermissions,
        [ERole.STANDARD_USER]: this.roleGroupFourPermissions,
        [ERole.SUBSIDIARY_CEO]: this.roleGroupSubsidiaryPermissions,
        [ERole.SUBSIDIARY_ADMINISTRATOR]: this.roleGroupSubsidiaryPermissions,
      };

      if (role.role === ERole.PERSONAL_ASSISTANT) {
        if (
          role.roleAssignments.find(
            (assignment) =>
              assignment.entityType === EUserAssignment.DEPARTMENT,
          )
        ) {
          const personalAssistantAccess = await this.roleGroupOnePermissions(
            action,
            role,
            true,
            year,
          );

          departmentIds.push(...personalAssistantAccess.departmentIds);
          divisionIds.push(...personalAssistantAccess.divisionIds);
        }

        if (
          role.roleAssignments.find(
            (assignment) => assignment.entityType === EUserAssignment.DIVISION,
          )
        ) {
          const personalAssistantAccess = await this.roleGroupTwoPermissions(
            action,
            role,
            true,
            year,
          );

          departmentIds.push(...personalAssistantAccess.departmentIds);
          divisionIds.push(...personalAssistantAccess.divisionIds);
        }

        if (
          role.roleAssignments.find(
            (assignment) =>
              assignment.entityType === EUserAssignment.SUBSIDIARY,
          )
        ) {
          const personalAssistantAccess =
            await this.roleGroupSubsidiaryPermissions(action, role, true, year);
          subsidiaryIds.push(...personalAssistantAccess.subsidiaryIds);
        }
      }

      const getPermissions = groupPermissions[role.role];
      if (getPermissions) {
        const result = await getPermissions.call(
          this,
          action,
          role,
          true,
          year,
        );

        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
        subsidiaryIds.push(...(result.subsidiaryIds || []));
      }
    }

    return this.expandOPEntityIdsWithConversionLinks({
      departmentIds: Array.from(new Set(departmentIds)).filter((item) => item),
      divisionIds: Array.from(new Set(divisionIds)).filter((item) => item),
      subsidiaryIds: Array.from(new Set(subsidiaryIds)).filter((item) => item),
    });
  }

  /**
   * Same rule as findOne: user can see an OP if VIEW_OP_PLAN scope includes the plan entity.
   */
  async userHasViewAccessToOperationPlanEntity(
    user: User,
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<boolean> {
    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW_OP_PLAN,
    );

    switch (entityType) {
      case EOperationPlanEntityType.DIVISION:
        return opPlanEntityIds.divisionIds.includes(entityId);
      case EOperationPlanEntityType.DEPARTMENT:
        return opPlanEntityIds.departmentIds.includes(entityId);
      case EOperationPlanEntityType.SUBSIDIARY:
        return opPlanEntityIds.subsidiaryIds.includes(entityId);
      default:
        return false;
    }
  }

  async getUserOPUpdatePermissions(
    user: User,
    assignment?: EUserAssignment,
  ): Promise<number[] | IOPEntityIds> {
    const departmentIds: number[] = [];
    const divisionIds: number[] = [];
    const subsidiaryIds: number[] = [];
    for (const role of user.roles) {
      if ([ERole.PLATFORM_ADMINISTRATOR, ERole.EXECUTIVE].includes(role.role)) {
        const result = await this.roleGroupThreePermissions(
          EPermissionAction.UPDATE_OP_PLAN,
          role,
          false,
        );
        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
        subsidiaryIds.push(...result.subsidiaryIds);
      }

      const groupPermissions = {
        [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]:
          this.roleGroupOnePermissions,
        [ERole.DEPARTMENT_ADMINISTRATOR]: this.roleGroupOnePermissions,
        [ERole.MANAGING_DIRECTOR]: this.roleGroupTwoPermissions,
        [ERole.DIVISION_ADMINISTRATOR]: this.roleGroupTwoPermissions,
        [ERole.STANDARD_USER]: this.roleGroupFourPermissions,
      };

      const getPermissions = groupPermissions[role.role];
      if (getPermissions) {
        const result = await getPermissions.call(
          this,
          EPermissionAction.UPDATE_OP_PLAN,
          role,
          false,
        );

        departmentIds.push(...result.departmentIds);
        divisionIds.push(...result.divisionIds);
      }
    }

    // Conversion-link expansion applied to the final id set (AOP-4875 §2.6),
    // so the objective / work-entity sub-panels this method scopes also surface
    // an archived predecessor's data.
    const expanded = await this.expandOPEntityIdsWithConversionLinks({
      divisionIds: Array.from(new Set(divisionIds)).filter((item) => item),
      departmentIds: Array.from(new Set(departmentIds)).filter((item) => item),
      subsidiaryIds: Array.from(new Set(subsidiaryIds)).filter((item) => item),
    });

    if (!assignment) {
      return expanded;
    }

    switch (assignment) {
      case EUserAssignment.DIVISION:
        return expanded.divisionIds;
      case EUserAssignment.DEPARTMENT:
        return expanded.departmentIds;
      default:
        return [];
    }
  }

  async getOpPlanEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<TDepartmentResponse | TDivisionResponse | TSubsidiaryResponse> {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return this.departmentService.findById(entityId, true);
      case EOperationPlanEntityType.DIVISION:
        return this.divisionService.findById(entityId, true);
      case EOperationPlanEntityType.SUBSIDIARY:
        return this.subsidiaryService.findById(entityId, true);
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WRONG_OPERATION_PLAN_ENTITY_TYPE,
        );
    }
  }

  /**
   * Read-only template preview (AOP-6614): materializes a template into an
   * OP-Plan body `{ title, sections }` for a selected entity, WITHOUT persisting
   * anything. Works for Published and Unpublished templates. Reuses the exact
   * chain the create flow runs (getOpPlanEntity → resolveEntityTypeLabel →
   * work programmes → materializeTemplate), minus the repository write — so the
   * FE renders it with the same OP-Plan-builder renderer.
   */
  async previewTemplate(
    templateId: string,
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<{
    title: string;
    sections: Record<string, unknown>;
    template: {
      name: string;
      status: EOpPlanTemplateStatus;
      year: number | null;
    };
  }> {
    const template = await this.opPlanTemplateRepository.findById(templateId);
    if (!template) {
      throw new NotFoundException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND,
      );
    }

    const opPlanEntity = await this.getOpPlanEntity(entityType, entityId);
    const workPrograms = await this.workProgramService.findMany();
    // Published templates carry a year; unpublished ones do not, so the preview
    // samples one for the CURRENT_YEAR/FUTURE_YEAR tokens — see the util for why
    // that sample is next year rather than this one (AOP-6995).
    const year = templatePreviewYear(template.year);

    const assignedShortNamesByPillarUid =
      await this.buildAssignedShortNamesByPillar(template);
    const { title, sections } = materializeTemplate(
      template as unknown as MaterializationTemplate,
      {
        id: entityId,
        fullName: opPlanEntity.fullName,
        shortName: opPlanEntity.shortName,
      },
      year,
      entityType,
      this.resolveEntityTypeLabel(opPlanEntity, entityType),
      workPrograms,
      assignedShortNamesByPillarUid,
    );

    return {
      title,
      sections,
      template: {
        name: template.name,
        status: template.status,
        year: template.year,
      },
    };
  }

  async changeHasOpFlag(
    entityType: EOperationPlanEntityType,
    entityId: number,
    hasOpPlan = true,
  ) {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return this.departmentService.changeHasAnOpPlanValue(
          entityId,
          hasOpPlan,
        );
      case EOperationPlanEntityType.DIVISION:
        return this.divisionService.changeHasAnOpPlanValue(entityId, hasOpPlan);
      case EOperationPlanEntityType.SUBSIDIARY:
        return this.subsidiaryService.changeHasAnOpPlanValue(
          entityId,
          hasOpPlan,
        );
      default:
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WRONG_OPERATION_PLAN_ENTITY_TYPE,
        );
    }
  }

  /**
   * The `ENTITY_TYPE`-token display label for a materialized OP title. Mirrors
   * the legacy title logic: a management-unit department renders as "Unit"
   * (which the coarse `EOperationPlanEntityType` enum can't express), otherwise
   * the entity-type name.
   */
  private resolveEntityTypeLabel(
    opPlanEntity: TDepartmentResponse | TDivisionResponse | TSubsidiaryResponse,
    entityType: EOperationPlanEntityType,
  ): string {
    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        return (opPlanEntity as TDepartmentResponse).type ===
          EDepartmentType.MANAGEMENT_UNIT
          ? 'Unit'
          : 'Department';
      case EOperationPlanEntityType.DIVISION:
        return 'Division';
      case EOperationPlanEntityType.SUBSIDIARY:
        return 'Subsidiary';
      default:
        return '';
    }
  }

  /**
   * Resolves the `{short names of assigned organizational entities}` variable
   * for a template's configurable Work Programmes pillars (AOP-6181): for each
   * pillar, the comma-joined short names of its assigned entities, keyed by
   * pillar uid. Assignment ids are frozen in the published template; the names
   * are resolved live here (so a post-publish rename shows the current name).
   * Returns an empty map for a legacy (no-pillars) template — the hardcoded
   * path needs nothing.
   */
  private async buildAssignedShortNamesByPillar(
    template: unknown,
  ): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const sections =
      (template as { sections?: Array<{ items?: unknown[] }> })?.sections ?? [];
    const pillars: WorkProgrammePillar[] = [];
    for (const section of sections) {
      for (const item of (section?.items ?? []) as WorkProgrammesItem[]) {
        if (item?.type === ETemplateItemType.WORK_PROGRAMMES) {
          pillars.push(...(item.pillars ?? []));
        }
      }
    }
    if (pillars.length === 0) {
      return result;
    }

    // Collect assigned ids per entity type across every pillar.
    const idsByType: Record<EOperationPlanEntityType, Set<number>> = {
      [EOperationPlanEntityType.DIVISION]: new Set(),
      [EOperationPlanEntityType.DEPARTMENT]: new Set(),
      [EOperationPlanEntityType.SUBSIDIARY]: new Set(),
    };
    for (const pillar of pillars) {
      for (const assigned of pillar.assignedEntities ?? []) {
        idsByType[assigned.entityType]?.add(assigned.id);
      }
    }

    // The seeded legacy-year templates carry pillars with no assignments
    // (AOP-7079), so this runs on every 2024–2026 OP creation — skip the three
    // lookups when there is nothing to resolve.
    const hasAssignments = Object.values(idsByType).some((ids) => ids.size > 0);
    if (!hasAssignments) {
      for (const pillar of pillars) {
        result.set(pillar.uid, '');
      }
      return result;
    }

    const [divisions, departments, subsidiaries] = await Promise.all([
      this.divisionService.findByIds([
        ...idsByType[EOperationPlanEntityType.DIVISION],
      ]),
      this.departmentService.findByIds([
        ...idsByType[EOperationPlanEntityType.DEPARTMENT],
      ]),
      this.subsidiaryService.findByIds([
        ...idsByType[EOperationPlanEntityType.SUBSIDIARY],
      ]),
    ]);

    const key = (type: EOperationPlanEntityType, id: number): string =>
      `${type}:${id}`;
    const shortNameByKey = new Map<string, string>();
    for (const row of divisions) {
      shortNameByKey.set(
        key(EOperationPlanEntityType.DIVISION, row.id),
        row.shortName,
      );
    }
    for (const row of departments) {
      shortNameByKey.set(
        key(EOperationPlanEntityType.DEPARTMENT, row.id),
        row.shortName,
      );
    }
    for (const row of subsidiaries) {
      shortNameByKey.set(
        key(EOperationPlanEntityType.SUBSIDIARY, row.id),
        row.shortName,
      );
    }

    // Per pillar: join the assigned short names in payload order, skipping any
    // id that no longer resolves (e.g. a since-deleted entity).
    for (const pillar of pillars) {
      const names = (pillar.assignedEntities ?? [])
        .map((assigned) =>
          shortNameByKey.get(key(assigned.entityType, assigned.id)),
        )
        .filter((name): name is string => Boolean(name));
      result.set(pillar.uid, names.join(', '));
    }
    return result;
  }

  /**
   * The legacy hardcoded-structure prefill. AOP-6612 replaced OP creation with
   * template materialization, so this is **unreachable from `create()`** — it is
   * retained (not deleted) for the Phase 9 retrofit-deletion story. Its WP guard
   * + `buildWorkProgrammesSection` call intentionally mirror the live path in
   * `create()`; keep them in sync if either changes before deletion.
   */
  async getOpPlanPreFilledFields(
    opPlanEntity: TDepartmentResponse | TDivisionResponse | TSubsidiaryResponse,
    opPlanYear: number,
    entityType: EOperationPlanEntityType,
  ) {
    let title: string;
    let sectionOneTitle: string;
    let sectionOneGoalSubsectionTitle: string;
    let sectionThreeTitle: string;
    const sectionThreeTable: Table = {
      columns: [
        {
          header: 'Key Processes',
          accessorKey: 'keyProcesses',
          size: 319.5,
        },
        { header: 'Outcomes', accessorKey: 'outcomes', size: 319.5 },
        { header: 'Deliverables', accessorKey: 'deliverables', size: 319.5 },
        {
          header: 'Primary Customers',
          accessorKey: 'primaryCustomers',
          size: 319.5,
        },
      ],
      data: [
        {
          uid: randomUUID(),
          keyProcesses: this.emptyRichText(),
          outcomes: this.emptyRichText(),
          deliverables: this.emptyRichText(),
          primaryCustomers: this.emptyRichText(),
        },
      ],
    };

    let sectionFourTitle: string;
    let sectionManPowerResourcesTitle: string;

    const sectionRisksTable: Table = {
      columns: [
        {
          header: 'Risks',
          accessorKey: 'risks',
          size: 639,
        },
        {
          header: 'Mitigants',
          accessorKey: 'mitigants',
          size: 639,
        },
      ],
      data: [
        {
          risks: this.emptyRichText(),
          mitigants: this.emptyRichText(),
        },
      ],
    };

    const includedChildrenStyles = createIncludedChildrenStyles();

    switch (entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        const { shortName, fullName, type } =
          opPlanEntity as TDepartmentResponse;

        title =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? `${fullName} Unit (${shortName}) ${opPlanYear} Operational Plan`
            : `${fullName} Department (${shortName}) ${opPlanYear} Operational Plan`;

        sectionOneTitle =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? `Overview of the ${shortName} Unit`
            : `Overview of the ${shortName} Department`;

        sectionOneGoalSubsectionTitle =
          type === EDepartmentType.MANAGEMENT_UNIT
            ? 'Management Unit Goal'
            : 'Departmental Goal';
        sectionThreeTitle = `${shortName} Collaboration and Synergies across the Bank`;
        sectionFourTitle = `${shortName}'s Operational Plan for ${opPlanYear}`;
        sectionManPowerResourcesTitle = `Manpower Resources needed to support ${shortName}'s ${opPlanYear} Operational Plan`;
        break;
      case EOperationPlanEntityType.DIVISION:
        const { shortName: divisionShortName, fullName: divisionFullName } =
          opPlanEntity as TDivisionResponse;
        title = `${divisionFullName} Division (${divisionShortName}) ${opPlanYear} Operational Plan`;

        sectionOneTitle = `Overview of the ${divisionShortName} Division`;
        sectionOneGoalSubsectionTitle = 'Division Goal';
        sectionThreeTitle = `${divisionShortName} Collaboration and Synergies across the Bank`;
        sectionFourTitle = `${divisionShortName}'s Operational Plan for ${opPlanYear}`;
        sectionManPowerResourcesTitle = `Manpower Resources needed to support ${divisionShortName}'s ${opPlanYear} Operational Plan`;
        break;
      case EOperationPlanEntityType.SUBSIDIARY:
        const { shortName: subsidiaryShortName, fullName: subsidiaryFullName } =
          opPlanEntity as TSubsidiaryResponse;
        title = `${subsidiaryFullName} Subsidiary (${subsidiaryShortName}) ${opPlanYear} Operational Plan`;
        break;
      default:
        break;
    }

    const workPrograms = await this.workProgramService.findMany();
    if (!workPrograms || workPrograms.length < 12) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.WORK_PROGRAMS_NOT_FOUND,
      );
    }
    workPrograms.forEach((workProgram, index) => {
      if (!workProgram.name || !workProgram.id) {
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WORK_PROGRAMS_NOT_FOUND,
        );
      }
    });
    const workProgramSection = {
      title: 'Work Programmes',
      subtitle:
        'KEY STRATEGIC INITIATIVES & ACTIVITIES (AT THE CORPORATE LEVEL) UNDER THE RELEVANT STRATEGIC PILLARS/OBJECTIVES : TIER 1',
      workPrograms: buildWorkProgrammesSection(workPrograms),
      content: null,
      entities: null,
      objectives: null,
      manpower: null,
      objectviesActivitiesHierarchy: null,
    };

    // TODO(AOP-6736): once template->OP materialization is wired (currently a
    // legacy-only, hardcoded path), a Subsidiary OP must be built from the
    // published template's sections/items filtered by their
    // `visibleForSubsidiary` flag (persisted on the template by AOP-6736)
    // instead of this hardcoded { section2 } literal. Until then Subsidiaries
    // keep the Work Programmes-only structure.
    const subsidiaryOpSections = {
      section2: workProgramSection,
    };

    const prefilled = {
      title,
      sections:
        entityType === EOperationPlanEntityType.SUBSIDIARY
          ? subsidiaryOpSections
          : {
              section1: {
                title: sectionOneTitle,
                content: [
                  {
                    type: ESectionContentType.SUBSECTION,
                    value: createSubsectionObject({
                      ...includedChildrenStyles,
                      text: `${opPlanEntity.shortName} Mission`,
                    }),
                  },
                  {
                    type: ESectionContentType.DESCRIPTION,
                    value: createDescriptionObject(),
                  },
                  {
                    type: ESectionContentType.SUBSECTION,
                    value: createSubsectionObject({
                      ...includedChildrenStyles,
                      text: `${opPlanEntity.shortName} Structure and Governance`,
                    }),
                  },
                  {
                    type: ESectionContentType.DESCRIPTION,
                    value: createDescriptionObject(),
                  },
                  {
                    type: ESectionContentType.SUBSECTION,
                    value: createSubsectionObject({
                      ...includedChildrenStyles,
                      text: `${sectionOneGoalSubsectionTitle}`,
                    }),
                  },
                  {
                    type: ESectionContentType.DESCRIPTION,
                    value: createDescriptionObject(),
                  },
                ],
                entities: null,
                objectives: null,
                manpower: null,
                objectviesActivitiesHierarchy: null,
                workPrograms: null,
              },
              section2: workProgramSection,
              section3: {
                title: sectionThreeTitle,
                keyProcessesTable: sectionThreeTable,
                entities: null,
                objectives: null,
                manpower: null,
                objectviesActivitiesHierarchy: null,
                workPrograms: null,
              },
              section4: {
                title: sectionFourTitle,
                entities: [],
                objectives: null,
                manpower: null,
                objectviesActivitiesHierarchy: null,
                workPrograms: null,
              },
              section6: {
                title: sectionManPowerResourcesTitle,
                manpower: [],
                entities: null,
                content: [
                  {
                    type: ESectionContentType.SUBSECTION,
                    value: createSubsectionObject({
                      ...includedChildrenStyles,
                      text: 'Required Manpower',
                    }),
                  },
                  {
                    type: ESectionContentType.DESCRIPTION,
                    value: createDescriptionObject(),
                  },
                ],
                objectives: null,
                objectviesActivitiesHierarchy: null,
                workPrograms: null,
              },
              section7: {
                title: 'Budget',
                content: [],
                budget: '',
                budgetData: buildDefaultBudgetTree(),
                entities: null,
                objectives: null,
                manpower: null,
                objectviesActivitiesHierarchy: null,
                workPrograms: null,
              },
              section8: {
                title: 'Risks and Mitigants',
                table: sectionRisksTable,
                entities: null,
                objectives: null,
                manpower: null,
                objectviesActivitiesHierarchy: null,
                workPrograms: null,
              },
            },
    };

    assignSectionUids(prefilled.sections);
    assignSectionIdentity(prefilled.sections);

    return prefilled;
  }

  async checkOPermissions(
    user: User,
    entityId: number,
    entityType: EOperationPlanEntityType,
    action: EPermissionAction,
    year?: number,
  ) {
    const opPlanEntityIds = await this.getUserOPPermissions(user, action, year);

    switch (entityType) {
      case EOperationPlanEntityType.DIVISION:
        if (!opPlanEntityIds.divisionIds.includes(entityId)) {
          throw new ForbiddenException(
            OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ACCESS_DENIED,
          );
        }
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        if (!opPlanEntityIds.departmentIds.includes(entityId)) {
          throw new ForbiddenException(
            OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ACCESS_DENIED,
          );
        }
        break;
      case EOperationPlanEntityType.SUBSIDIARY:
        if (!opPlanEntityIds.subsidiaryIds.includes(entityId)) {
          throw new ForbiddenException(
            OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ACCESS_DENIED,
          );
        }
        break;
      default:
        break;
    }

    // AOP-4875 §2.6: an archived entity's plans stay visible (its id resolves
    // via the conversion-link expansion), but access is read-only — reject any
    // content mutation. Reads (view, PDF) pass through.
    const READONLY_OP_ACTIONS: EPermissionAction[] = [
      EPermissionAction.VIEW_OP_PLAN,
      EPermissionAction.GENERATE_OP_PLAN_PDF,
    ];
    if (
      !READONLY_OP_ACTIONS.includes(action) &&
      (await this.isArchivedOpEntity(entityType, entityId))
    ) {
      throw new ForbiddenException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }
  }

  /**
   * Whether an OP entity is archived. `isArchived` is only ever set during a
   * conversion (which also sets the `convertedTo*Id` link), so the archived
   * conversion-link lookup doubles as the archived check — no heavier findById.
   * Subsidiaries have no conversion flow, so they are never archived.
   */
  /**
   * AOP-6910 — public, non-throwing "does this plan belong to an archived
   * entity?" check. Two consumers: the reopen guard (AC 10.a.iii.1) and the
   * `belongsToArchivedEntity` flag on the OP-plan detail response.
   *
   * Deliberately NOT `assertMainNotArchivedById`: that throws the generic
   * `ENTITY_ARCHIVED` (260), which is the wrong code for the reopen path and
   * unusable for a render-time flag.
   */
  async belongsToArchivedEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<boolean> {
    return this.isArchivedOpEntity(entityType, entityId);
  }

  private async isArchivedOpEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<boolean> {
    // Reads the `isArchived` flag directly (one cheap lookup) rather than
    // inferring it from conversion-link presence, so a link-less archived
    // entity is still treated as view-only. Subsidiaries have no archive flow.
    if (entityType === EOperationPlanEntityType.DEPARTMENT) {
      return this.departmentService.isArchivedById(entityId);
    }
    if (entityType === EOperationPlanEntityType.DIVISION) {
      return this.divisionService.isArchivedById(entityId);
    }
    return false;
  }

  async listOperationPlanComments(
    planId: string,
    user: User,
  ): Promise<OperationPlanCommentResponseEntity[]> {
    await this.assertMainNotArchivedById(planId);
    const mainOp = await this.getOPById(planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.VIEW_OP_PLAN,
      mainOp.year,
    );
    return this.operationPlanCommentService.findByPlanForUser(planId, user.id);
  }

  async createOperationPlanComment(
    planId: string,
    dto: CreateOperationPlanCommentDto,
    user: User,
  ): Promise<OperationPlanCommentResponseEntity> {
    await this.assertMainNotArchivedById(planId);
    const mainOp = await this.getOPById(planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.COMMENT_OP_PLAN,
      mainOp.year,
    );
    return this.operationPlanCommentService.create(planId, dto, user.id);
  }

  async updateOperationPlanComment(
    commentId: string,
    dto: UpdateOperationPlanCommentDto,
    user: User,
  ): Promise<void> {
    const comment =
      await this.operationPlanCommentService.getCommentById(commentId);
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    await this.assertMainNotArchivedById(comment.planId);
    const mainOp = await this.getOPById(comment.planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.COMMENT_OP_PLAN,
      mainOp.year,
    );
    await this.operationPlanCommentService.updateCommentText({
      commentId,
      userId: user.id,
      planId: comment.planId,
      text: dto.text,
      renderedHtml: dto.renderedHtml,
      mentionedUserIds: dto.mentionedUserIds,
    });

    if (dto.mentionedUserIds !== undefined) {
      const after =
        await this.operationPlanCommentService.getCommentById(commentId);
      if (after && after.visibility === 'published') {
        try {
          await this.operationPlanCommentNotificationService.handleCommentOrReplyMentionsAfterUpdate(
            {
              planId: comment.planId,
              commentId,
              replyId: null,
              mentionedUserIds: dto.mentionedUserIds ?? [],
              actorUserId: user.id,
            },
          );
        } catch (err) {
          this.logger.error('COMMENT_NOTIFY_MENTION_UPDATE_FAILED', {
            commentId,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    this.operationPlanEventService.emitCommentsUpdate(comment.planId, {
      action: 'comment_updated',
      commentId,
    });
  }

  async deleteOperationPlanComment(
    commentId: string,
    user: User,
  ): Promise<void> {
    const comment =
      await this.operationPlanCommentService.getCommentById(commentId);
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    await this.assertMainNotArchivedById(comment.planId);
    const mainOp = await this.getOPById(comment.planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.COMMENT_OP_PLAN,
      mainOp.year,
    );
    await this.operationPlanCommentService.deleteComment({
      commentId,
      userId: user.id,
    });

    this.operationPlanEventService.emitCommentsUpdate(comment.planId, {
      action: 'comment_deleted',
      commentId,
    });
  }

  async addOperationPlanCommentReply(
    commentId: string,
    dto: CreateCommentReplyDto,
    user: User,
  ): Promise<void> {
    const comment =
      await this.operationPlanCommentService.getCommentById(commentId);
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    await this.assertMainNotArchivedById(comment.planId);
    const mainOp = await this.getOPById(comment.planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.VIEW_OP_PLAN,
      mainOp.year,
    );
    const replyId = await this.operationPlanCommentService.addReply({
      commentId,
      userId: user.id,
      planId: comment.planId,
      text: dto.text,
      renderedHtml: dto.renderedHtml,
      mentionedUserIds: dto.mentionedUserIds,
    });

    try {
      await this.operationPlanCommentNotificationService.handleReplyCreated({
        planId: comment.planId,
        commentId,
        replyId,
        actorUserId: user.id,
      });
    } catch (err) {
      this.logger.error('COMMENT_NOTIFY_REPLY_FAILED', {
        planId: comment.planId,
        commentId,
        replyId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    this.operationPlanEventService.emitCommentsUpdate(comment.planId, {
      action: 'reply_created',
      commentId,
    });
  }

  async updateOperationPlanCommentReply(
    commentId: string,
    replyId: string,
    dto: UpdateCommentReplyDto,
    user: User,
  ): Promise<void> {
    const comment =
      await this.operationPlanCommentService.getCommentById(commentId);
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    await this.assertMainNotArchivedById(comment.planId);
    const mainOp = await this.getOPById(comment.planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.VIEW_OP_PLAN,
      mainOp.year,
    );
    await this.operationPlanCommentService.updateReply({
      commentId,
      replyId,
      userId: user.id,
      planId: comment.planId,
      text: dto.text,
      renderedHtml: dto.renderedHtml,
      mentionedUserIds: dto.mentionedUserIds,
    });

    if (dto.mentionedUserIds !== undefined) {
      const after =
        await this.operationPlanCommentService.getCommentById(commentId);
      if (after && after.visibility === 'published') {
        try {
          await this.operationPlanCommentNotificationService.handleCommentOrReplyMentionsAfterUpdate(
            {
              planId: comment.planId,
              commentId,
              replyId,
              mentionedUserIds: dto.mentionedUserIds ?? [],
              actorUserId: user.id,
            },
          );
        } catch (err) {
          this.logger.error('COMMENT_NOTIFY_MENTION_REPLY_UPDATE_FAILED', {
            commentId,
            replyId,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    this.operationPlanEventService.emitCommentsUpdate(comment.planId, {
      action: 'reply_updated',
      commentId,
      replyId,
    });
  }

  async resolveOperationPlanComment(
    commentId: string,
    user: User,
  ): Promise<void> {
    const comment =
      await this.operationPlanCommentService.getCommentById(commentId);
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    await this.assertMainNotArchivedById(comment.planId);
    const mainOp = await this.getOPById(comment.planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.COMMENT_OP_PLAN,
      mainOp.year,
    );

    const author = await this.userService.findById(comment.authorId);
    const allowNonAuthor = author ? author.isActive === false : false;

    await this.operationPlanCommentService.resolveComment({
      commentId,
      resolverUserId: user.id,
      allowNonAuthor,
    });

    try {
      await this.operationPlanCommentNotificationService.handleResolved({
        planId: comment.planId,
        commentId,
        resolverUserId: user.id,
      });
    } catch (err) {
      this.logger.error('COMMENT_NOTIFY_RESOLVED_FAILED', {
        commentId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    this.operationPlanEventService.emitCommentsUpdate(comment.planId, {
      action: 'comment_resolved',
      commentId,
    });
  }

  async unresolveOperationPlanComment(
    commentId: string,
    user: User,
  ): Promise<void> {
    const comment =
      await this.operationPlanCommentService.getCommentById(commentId);
    if (!comment) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OP_PLAN_COMMENT_NOT_FOUND,
      );
    }
    await this.assertMainNotArchivedById(comment.planId);
    const mainOp = await this.getOPById(comment.planId, true);
    await this.checkOPermissions(
      user,
      mainOp.entityId,
      mainOp.entityType,
      EPermissionAction.COMMENT_OP_PLAN,
      mainOp.year,
    );

    const author = await this.userService.findById(comment.authorId);
    const allowNonAuthor = author ? author.isActive === false : false;

    await this.operationPlanCommentService.unresolveComment({
      commentId,
      resolverUserId: user.id,
      allowNonAuthor,
    });

    try {
      await this.operationPlanCommentNotificationService.handleReopened({
        planId: comment.planId,
        commentId,
        actorUserId: user.id,
      });
    } catch (err) {
      this.logger.error('COMMENT_NOTIFY_REOPENED_FAILED', {
        commentId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    this.operationPlanEventService.emitCommentsUpdate(comment.planId, {
      action: 'comment_unresolved',
      commentId,
    });
  }

  async create(data: CreateOperationPlanDto, user: User) {
    const { entityType, entityId, year } = data;
    const opPlanEntity = await this.getOpPlanEntity(entityType, entityId);

    const allowedYears = this.getAllowedOpYears();
    if (!allowedYears.includes(year)) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_YEAR_NOT_ALLOWED,
      );
    }
    // AOP-6910 AC 10.a.vi — narrows the window further for a converted division.
    await this.assertPastYearAllowedForEntity(entityType, entityId, year);
    const existingOPYears = await this.getExistingOPYearsAcrossChain(
      entityId,
      entityType,
    );
    if (existingOPYears.includes(year)) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS,
      );
    }
    if (!opPlanEntity.canHasAnOpPlan) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_CAN_NOT_BE_CREATED,
      );
    }

    await this.checkOPermissions(
      user,
      entityId,
      entityType,
      EPermissionAction.CREATE_OP_PLAN,
      year,
    );

    const template =
      await this.opPlanTemplateRepository.findPublishedByYear(year);
    if (!template) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.NO_PUBLISHED_TEMPLATE_FOR_YEAR,
      );
    }

    const workPrograms = await this.workProgramService.findMany();
    if (!workPrograms || workPrograms.length < 12) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.WORK_PROGRAMS_NOT_FOUND,
      );
    }
    workPrograms.forEach((workProgram) => {
      if (!workProgram.name || !workProgram.id) {
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.WORK_PROGRAMS_NOT_FOUND,
        );
      }
    });

    // The stored template shape is loose (`sections`/`opPlanTitleFormat` are
    // untyped Mongo objects); the double-cast to the util's typed view is
    // deliberate — materialization tolerates the loose storage by design.
    const assignedShortNamesByPillarUid =
      await this.buildAssignedShortNamesByPillar(template);
    const opPlanPreFieldData = materializeTemplate(
      template as unknown as MaterializationTemplate,
      {
        id: entityId,
        fullName: opPlanEntity.fullName,
        shortName: opPlanEntity.shortName,
      },
      year,
      entityType,
      this.resolveEntityTypeLabel(opPlanEntity, entityType),
      workPrograms,
      assignedShortNamesByPillarUid,
    );

    const result = await this.operationPlanRepository.create({
      entityType,
      entityId,
      year,
      status: EOperationPlanStatus.DRAFT,
      createdByUser: user.id,
      templateId: template.id,
      legacyOpPlan: false,
      ...opPlanPreFieldData,
    });

    await this.changeHasOpFlag(entityType, entityId, true);

    try {
      await this.updateDashBoardData();
    } catch (error) {
      this.logger.error('Error updating dashboard data:', error);
    }

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logCreate({
        entityType: EAuditEntity.OP_PLAN,
        entityId: result._id?.toString?.() ?? '',
        entityName: result.title ?? `OP Plan ${year}`,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.opAuditMetadata({
          entityType,
          entityId,
          _id: result._id,
        }),
        snapshot: {
          entityType,
          entityId,
          year,
          status: EOperationPlanStatus.DRAFT,
          opPlanTitle: result.title ?? `OP Plan ${year}`,
        },
      });
    }

    return {
      ...result,
      id: result._id,
    };
  }

  async getOPById(id: string, throwError = true): Promise<OperationPlan> {
    const op = await this.operationPlanRepository.findOne(id);
    if (!op && throwError) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    return op;
  }

  assertNotArchived(plan: Partial<OperationPlan> | null | undefined): void {
    if (plan?.isArchived) {
      throw new ForbiddenException(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_IS_ARCHIVED,
      );
    }
  }

  async assertMainNotArchivedById(mainOpId: string): Promise<void> {
    const plan = (await this.operationPlanRepository.findOne(
      mainOpId,
    )) as unknown as OperationPlan | null;
    this.assertNotArchived(plan);

    // AOP-4875: the plan document's own `isArchived` flag (checked above) can
    // diverge from the *entity's* archived state — a department can be archived
    // (converted away) while its historical plan document is not. Edit-context
    // paths that route through here (e.g. editStart) never call
    // checkOPermissions, so without this guard an archived-entity plan whose
    // document is live would remain editable. Reject any edit on an archived
    // entity, mirroring the checkOPermissions view-only guard.
    if (
      plan &&
      (await this.isArchivedOpEntity(plan.entityType, plan.entityId))
    ) {
      throw new ForbiddenException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    }
  }

  async findOne({
    id,
    user,
    copy = false,
    includeDuplicatedActivitiesCount = false,
  }: {
    id: string;
    user: User;
    copy?: boolean;
    includeDuplicatedActivitiesCount?: boolean;
  }) {
    let operationPlan = copy
      ? await this.getOpCopyById(id, user.id)
      : await this.getOPById(id, true);

    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW_OP_PLAN,
    );

    switch (operationPlan.entityType) {
      case EOperationPlanEntityType.DIVISION:
        if (!opPlanEntityIds.divisionIds.includes(operationPlan.entityId)) {
          return {};
        }
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        if (!opPlanEntityIds.departmentIds.includes(operationPlan.entityId)) {
          return {};
        }
        break;
      case EOperationPlanEntityType.SUBSIDIARY:
        if (!opPlanEntityIds.subsidiaryIds.includes(operationPlan.entityId)) {
          return {};
        }
        break;
      default:
        break;
    }

    const operationPlanEntity = await this.getOpPlanEntity(
      operationPlan.entityType,
      operationPlan.entityId,
    );

    const createdByUser = await this.userService.getUserNameById(
      operationPlan.createdByUser,
    );

    let changedByUser = null;
    let formatedOpResponse = null;

    if (!copy) {
      const op = operationPlan as OperationPlan;
      changedByUser = await this.userService.getUserNameById(
        op?.changedByUser ? op.changedByUser : op.createdByUser,
      );

      const [opWithVersion] =
        await this.operationalPlanVersionService.addPreviousVersionsToOpPlans([
          operationPlan as OperationPlan,
        ]);

      const operationPlanWithImages =
        await this.fileService.processObjectAndDownloadImages(operationPlan);
      operationPlan = operationPlanWithImages.updatedOpPlan;

      formatedOpResponse = {
        id: operationPlan._id.toString(),
        ...operationPlan,
        changedByUser,
        createdByUser,
        previousVersions: opWithVersion.previousVersions,
        [String(operationPlan.entityType).toLowerCase()]: operationPlanEntity,
      };
    } else {
      formatedOpResponse = {
        id: operationPlan._id.toString(),
        ...operationPlan,
        changedByUser,
        createdByUser,
        [String(operationPlan.entityType).toLowerCase()]: operationPlanEntity,
      };
    }

    if (
      this.checkIfOpNeedsDuplicatesCounter(user) &&
      includeDuplicatedActivitiesCount
    ) {
      formatedOpResponse['duplicatedActivitiesCount'] =
        await this.activityDuplicateService.countRelativeOpDuplicates(
          formatedOpResponse.id,
        );
    }

    // AOP-6910 AC 10.a.iii.1 — render-time signal for the disabled Reopen
    // button. Computed from the plan's own entity, so an edit copy reports the
    // same value as its main plan.
    formatedOpResponse['belongsToArchivedEntity'] =
      await this.belongsToArchivedEntity(
        operationPlan.entityType,
        operationPlan.entityId,
      );

    return formatedOpResponse;
  }

  sortByPriority(
    records: OperationPlan[],
    priorityList: IUserRoleAssignment[],
    operationalPlanListDto: GetOperationPlanListDto,
  ): OperationPlan[] {
    const { limit, page } = operationalPlanListDto;
    const startIndex = (page - 1) * limit;

    return records
      .sort((a, b) => {
        const aInPriority = priorityList.some(
          (p) =>
            p.entityType.toLowerCase() === a.entityType.toLowerCase() &&
            p.entityId === a.entityId,
        );
        const bInPriority = priorityList.some(
          (p) =>
            p.entityType.toLowerCase() === b.entityType.toLowerCase() &&
            p.entityId === b.entityId,
        );

        if (aInPriority === bInPriority) {
          return 0;
        }

        if (aInPriority) return -1;

        return 1;
      })
      .slice(startIndex, startIndex + limit);
  }

  async findAll(operationalPlanListDto: GetOperationPlanListDto, user: User) {
    try {
      const { opPlanFilter, adminTabType, search } = operationalPlanListDto;

      let opPlanEntityIds;
      try {
        opPlanEntityIds = await this.getUserOPPermissions(
          user,
          EPermissionAction.VIEW_OP_PLAN,
        );
      } catch (error) {
        this.logger.error('Failed to fetch user OP permissions:', error);
        throw new Error('Error fetching user permissions.');
      }

      if (
        !opPlanEntityIds?.divisionIds?.length &&
        !opPlanEntityIds?.departmentIds?.length &&
        !opPlanEntityIds?.subsidiaryIds?.length
      ) {
        return { count: 0, rows: [] };
      }

      let rows, count;
      try {
        ({ rows, count } =
          await this.operationPlanRepository.findAndCountAllOpPlans(
            opPlanFilter,
            adminTabType,
            opPlanEntityIds,
            { sort: { title: 1 }, search },
            user,
          ));
      } catch (error) {
        this.logger.error('Failed to fetch operation plans:', error);
        throw new Error('Error fetching operation plans.');
      }

      if (!count) return { rows: [], count: 0 };

      let opPlansWithVersions;
      try {
        opPlansWithVersions =
          await this.operationalPlanVersionService.addPreviousVersionsToOpPlans(
            rows as unknown as OperationPlan[],
          );
      } catch (error) {
        this.logger.error(
          'Failed to add previous versions to operation plans:',
          error,
        );
        opPlansWithVersions = rows;
      }

      let sortedOP;
      try {
        sortedOP = this.sortByPriority(
          opPlansWithVersions as unknown as OperationPlan[],
          this.userService.getUserAssignmentsForOp(user),
          operationalPlanListDto,
        );
      } catch (error) {
        this.logger.error('Failed to sort operation plans:', error);
        sortedOP = opPlansWithVersions;
      }

      let copyCountByPlanId: Record<string, number> = {};
      try {
        copyCountByPlanId =
          await this.operationPlanCopyRepository.countCopiesByMainOpIds(
            sortedOP.map((op) => op._id.toString()),
          );
      } catch (error) {
        this.logger.warn(
          'Failed to fetch unpublished changes counts for operation plans:',
          error,
        );
      }

      const opPlanWithRelations = await Promise.all(
        sortedOP.map(async (opPlan) => {
          try {
            const [
              operationPlanEntity,
              createdByUser,
              changedByUser,
              isAltered,
              isRecallAvailible,
            ] = await Promise.all([
              this.getOpPlanEntity(opPlan.entityType, opPlan.entityId).catch(
                (error) => {
                  this.logger.warn(
                    `Failed to fetch entity for OP plan ${opPlan._id}:`,
                    error,
                  );
                  return null;
                },
              ),
              this.userService
                .getUserNameById(opPlan.createdByUser)
                .catch((error) => {
                  this.logger.warn(
                    `Failed to fetch creator name for ${opPlan._id}:`,
                    error,
                  );
                  return 'Unknown';
                }),
              opPlan.changedByUser
                ? this.userService
                    .getUserNameById(opPlan.changedByUser)
                    .catch((error) => {
                      this.logger.warn(
                        `Failed to fetch changer name for ${opPlan._id}:`,
                        error,
                      );
                      return null;
                    })
                : null,
              this.getAlteredStatusByOpPlan(opPlan._id.toString()).catch(
                (error) => {
                  this.logger.log(opPlan._id.toString());
                  return false;
                },
              ),
              this.isRecallAvailible(opPlan._id.toString(), user).catch(
                (error) => {
                  return false;
                },
              ),
            ]);

            const copyIds = opPlan.copies
              ? opPlan.copies.map((copy) => copy._id)
              : [];

            const totalUnpublishedChanges =
              copyCountByPlanId[opPlan._id.toString()] ?? 0;

            const formatedResponse = {
              ...opPlan,
              copies: copyIds,
              hasUnpublishedChanges: totalUnpublishedChanges > 0,
              id: opPlan._id,
              changedByUser,
              createdByUser,
              isAltered,
              isRecallAvailible,
              [String(opPlan.entityType).toLowerCase()]: operationPlanEntity,
            };

            if (this.checkIfOpNeedsDuplicatesCounter(user)) {
              formatedResponse['duplicatedActivitiesCount'] =
                await this.activityDuplicateService.countRelativeOpDuplicates(
                  opPlan._id.toString(),
                );
            }

            return formatedResponse;
          } catch (error) {
            this.logger.error(
              `Error processing operation plan ${opPlan._id}:`,
              error,
            );
            return null;
          }
        }),
      );

      const filteredOpPlanWithRelations = opPlanWithRelations.filter(Boolean);

      return { rows: filteredOpPlanWithRelations, count };
    } catch (error) {
      this.logger.error('Unexpected error in findAll:', error);
      throw new Error('Failed to fetch operation plans.');
    }
  }

  async findAllOPTitlesByIds(opIds: string[]) {
    return this.operationPlanRepository.getAllOPTitlesByIds(opIds);
  }

  async findAllByIds(opIdsArr: string[]) {
    return this.operationPlanRepository.findAllByIdsArr(opIdsArr); //- test
  }

  async getOpPlanUsageSnapshotsByIds(
    opIds: string[],
  ): Promise<{ _id: string; year: number; isArchived?: boolean }[]> {
    if (!opIds.length) {
      return [];
    }

    const plans = await this.operationPlanRepository.findAllByIdsArr(opIds, {
      year: 1,
      isArchived: 1,
    });

    return plans.map((plan) => ({
      _id: String(plan._id),
      year: plan.year,
      isArchived: plan.isArchived,
    }));
  }

  async findAllForDCR() {
    return this.operationPlanRepository.findAll();
  }

  async getAvailableObjectivesByOP(
    opId: string,
    getObjectivesByOpDto: GetObjectivesByOpDto,
    user: User,
  ): Promise<{ rows: ObjectiveEntity[]; count: number }> {
    const { showMainTierObjectives, ...filters } = getObjectivesByOpDto;
    const op = await this.getOPById(opId, true);

    if (showMainTierObjectives) {
      const { id: assessmentLevelId } =
        await this.assessmentLevelService.findOneByTypeAndTitle(
          EAssessmentLevelType.OBJECTIVE,
          EAssessmentLevelOP.TIER_1,
        );
      return this.objectiveService.findAllWithoutRestrictions(
        {
          ...filters,
          onlyActiveRetirementStatus: true,
        },
        assessmentLevelId,
      );
    }
    const { divisionIds, departmentIds } =
      (await this.getUserOPUpdatePermissions(user)) as IOPEntityIds;

    switch (op.entityType) {
      case EOperationPlanEntityType.DEPARTMENT:
        if (!departmentIds.length) {
          return {
            count: 0,
            rows: [],
          };
        }
        return this.objectiveService.findAllWithoutRestrictions({
          departmentIds,
          ...filters,
          onlyActiveRetirementStatus: true,
        });
      case EOperationPlanEntityType.DIVISION:
        if (!divisionIds.length) {
          return {
            count: 0,
            rows: [],
          };
        }
        return this.objectiveService.findAllWithoutRestrictions({
          divisionIds,
          ...filters,
          onlyActiveRetirementStatus: true,
        });
      default:
        break;
    }
  }

  async getAvailableDepartmentsByOP(
    opId: string,
    paginationDto: GetAllDepartmentsDto,
    user: User,
  ): Promise<{ rows: TDepartmentResponse[]; count: number }> {
    const op = await this.getOPById(opId, true);

    if (op.entityType !== EOperationPlanEntityType.DIVISION) {
      return {
        rows: [],
        count: 0,
      };
    }

    const isPlatformAdmin = user.roles.some(
      (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
    );

    const entityIdsArr = isPlatformAdmin
      ? []
      : ((await this.getUserOPUpdatePermissions(
          user,
          EUserAssignment.DEPARTMENT,
        )) as number[]);

    if (!entityIdsArr.length && !isPlatformAdmin) {
      return {
        rows: [],
        count: 0,
      };
    }

    return this.departmentService.findAllByIdsArrAndDivision(
      paginationDto,
      entityIdsArr,
      op.entityId,
    );
  }

  async getAvailableAssessmentLevels(user: User, includeRetired = false) {
    const { divisionIds, departmentIds } =
      (await this.getUserOPUpdatePermissions(user)) as IOPEntityIds;

    if (!divisionIds.length && !departmentIds.length) {
      return {
        rows: [],
        count: 0,
      };
    }

    // Active tiers only for OP authoring; the Dashboard passes includeRetired.
    return this.assessmentLevelService.findAllByTypeOP(
      EAssessmentLevelType.OP,
      includeRetired,
    );
  }

  async getMeasuresList(paginationDto: GetAvailableMeasureDto) {
    const { page, limit, search } = paginationDto;
    const offset = (page - 1) * limit;
    const where = {};

    if (search) {
      where['measureName'] = { [Op.iLike]: `%${search}%` };
    }

    return this.measureModel.findAndCountAll({
      order: [['measureName', 'ASC']],
      limit,
      offset,
      where,
      include: [
        {
          model: TargetType,
          as: 'targetType',
        },
      ],
    });
  }

  async getAvailableUnits(
    getOpUnitsDto: GetOpUnitsDto,
    user: User,
  ): Promise<PaginationOutputEntity<IDbUnit>> {
    const { entityId, ...filter } = getOpUnitsDto;

    const isPlatformAdmin = user.roles.some(
      (role) => role.role === ERole.PLATFORM_ADMINISTRATOR,
    );

    if (!isPlatformAdmin) {
      const { divisionIds, departmentIds } =
        (await this.getUserOPUpdatePermissions(user)) as IOPEntityIds;

      switch (getOpUnitsDto.entityType) {
        case EOperationPlanEntityType.DIVISION:
          if (!divisionIds.includes(entityId)) {
            return {
              rows: [],
              count: 0,
            };
          }
          break;
        case EOperationPlanEntityType.DEPARTMENT:
          if (!departmentIds.includes(entityId)) {
            return {
              rows: [],
              count: 0,
            };
          }
          break;
        default:
          break;
      }
    }

    return this.unitService.findManyByEntityType(filter, entityId);
  }

  async removeUnusedOpPlanImages(
    newImageUrls: string[],
    opPlanId: string,
  ): Promise<void> {
    const oldImageLinks =
      await this.operationPlanImageRepository.findAllImagesToRemove(
        opPlanId,
        newImageUrls,
      );

    for (const oldLink of oldImageLinks) {
      if (!newImageUrls.includes(oldLink.url)) {
        await this.operationPlanImageRepository.delete(String(oldLink._id));
        await this.fileService.deleteImageFromS3(oldLink.url);
      }
    }
  }

  // *deprecated*
  findEntityIds(data: OperationPlan | OperationPlanCopy): number[] {
    const activityIds = [];

    function recurse(obj) {
      if (Array.isArray(obj)) {
        obj.forEach((item) => recurse(item));
      } else if (typeof obj === 'object' && obj !== null) {
        if (obj.item && obj.item.id) {
          activityIds.push(obj.item.id);
        }

        Object.keys(obj).forEach((key) => {
          recurse(obj[key]);
        });
      }
    }

    recurse(data);
    return activityIds;
  }

  private findWorkEntityIds(data: OperationPlan | OperationPlanCopy): number[] {
    const activityIds = [];

    function recurse(obj) {
      if (Array.isArray(obj)) {
        obj.forEach((item) => recurse(item));
      } else if (typeof obj === 'object' && obj !== null) {
        if (obj.item && obj.item.id) {
          activityIds.push(obj.item.id);
        }

        Object.keys(obj).forEach((key) => {
          recurse(obj[key]);
        });
      }
    }

    recurse(data);
    return activityIds;
  }

  getObjectiveItemsId(document: OperationPlan | OperationPlanCopy) {
    const resolved = getObjectivesHierarchySection(document.sections);
    if (!resolved) {
      return [];
    }
    const root = resolved.section.objectviesActivitiesHierarchy;
    const ids = new Set<number>();

    function recurse(node: any) {
      if (Array.isArray(node)) {
        node.forEach(recurse);
      } else if (typeof node === 'object' && node !== null) {
        if (node.id != null && node.tierId != null) {
          ids.add(Number(node.id));
        }
        if (node.children && Array.isArray(node.children)) {
          node.children.forEach(recurse);
        }
      }
    }

    recurse(root);
    return Array.from(new Set(ids)) ?? [];
  }

  collectMeasureIds(obj) {
    const ids = new Set();

    function recursiveCollect(o) {
      if (o && typeof o === 'object') {
        if (o.measure && o.measure.id) {
          ids.add(o.measure.id);
        }

        if (Array.isArray(o)) {
          o.forEach((item) => recursiveCollect(item));
        } else {
          for (const key in o) {
            if (o.hasOwnProperty(key)) {
              recursiveCollect(o[key]);
            }
          }
        }
      }
    }

    recursiveCollect(obj);

    return Array.from(ids) as number[];
  }

  async updateOpAndRelatedEntity(
    id: string,
    updatedOpPlan: Partial<OperationPlanCopy> | Partial<OperationPlan>,
    changedByUser: number | CreatedByUser,
    isCopy = false,
  ): Promise<OperationPlan> {
    if (updatedOpPlan.sections) {
      this.cleanNullValuesFromContent(updatedOpPlan);
    }
    const operationPlanFields = {
      ...updatedOpPlan,
      changedByUser,
    } as unknown as OperationPlan;

    const result = isCopy
      ? await this.operationPlanCopyRepository.update(
          id,
          operationPlanFields as unknown as OperationPlanCopy,
        )
      : await this.operationPlanRepository.update(id, operationPlanFields);

    const updatedSections = await this.createAndAddStepsToOp(result);
    await this.operationPlanRepository.update(id, {
      sections: updatedSections,
    } as unknown as OperationPlan);

    return (await this.operationPlanRepository.findOne(id)) as OperationPlan;
  }

  private cleanNullValuesFromContent(
    operationPlan:
      | OperationPlan
      | Partial<OperationPlan>
      | Partial<OperationPlanCopy>,
  ): void {
    if (!operationPlan.sections) {
      return;
    }

    // Only drops null/undefined content entries — preserves FE-provided `uid` on blocks and tables.
    for (const sectionKey in operationPlan.sections) {
      const section = operationPlan.sections[sectionKey];
      if (section && section.content && Array.isArray(section.content)) {
        section.content = section.content.filter(
          (item: Content): item is Content =>
            item !== null && item !== undefined,
        );
      }
    }

    // Self-heal missing `uid`s from FE-supplied payloads (idempotent: leaves
    // existing uids untouched). Keeps every dynamic section structure stable.
    assignSectionUids(operationPlan.sections);
    assignSectionIdentity(operationPlan.sections);
  }

  async updateOpPlan(
    id: string,
    data: OperationPlan,
    user: User,
    isConflictsResolved = false,
  ) {
    const transaction = await this.sequelize.transaction();

    try {
      const { entityType, entityId } = data;
      const opDocument = await this.findOne({
        id,
        user,
        copy: true,
      });

      const mainPlanIdForArchiveCheck =
        (opDocument as OperationPlanCopy)?.mainOpPlanId?.toString?.() ?? id;
      await this.assertMainNotArchivedById(mainPlanIdForArchiveCheck);

      await this.checkOPermissions(
        user,
        entityId,
        entityType,
        EPermissionAction.UPDATE_OP_PLAN,
      );

      // On an explicit "Update from published version" (resolve), fast-forward
      // sections only the published version changed into the copy. The conflict
      // list the FE resolves is narrowed to genuine conflicts, so non-conflicting
      // updates aren't sent back by the FE and would otherwise be lost until a
      // full reload (AOP-3677). Gated on `isConflictsResolved` so a plain
      // autosave never silently pulls another user's changes mid-edit.
      const opCopyForMerge = opDocument as OperationPlanCopy;
      if (isConflictsResolved && hasSections(opCopyForMerge.baseSections)) {
        const mainForMerge = await this.getOPById(
          mainPlanIdForArchiveCheck,
          true,
        );
        const { merged } = detectSectionConflicts(
          opCopyForMerge.baseSections,
          mainForMerge.sections,
          data.sections,
        );
        data.sections = merged as unknown as typeof data.sections;
      }

      this.cleanNullValuesFromContent(data);

      const processObjectAndUploadImagesResp =
        await this.fileService.processObjectAndUploadImages(data);
      let updatedOpPlan = processObjectAndUploadImagesResp.updatedOpPlan;
      const newImageUrls = processObjectAndUploadImagesResp.newImageUrls;

      await this.removeUnusedOpPlanImages(newImageUrls, id);
      await this.operationPlanImageRepository.insertMany(
        newImageUrls.map((url) => {
          return {
            url,
            operationPlanId: id,
          } as OperationPlanImage;
        }),
      );

      await this.updateOpAndRelatedEntity(id, updatedOpPlan, user.id, true);

      const opCopy = opDocument as OperationPlanCopy;
      const mainOpPlan =
        typeof opCopy.mainOpPlanId === 'object' &&
        opCopy.mainOpPlanId !== null &&
        '_id' in opCopy.mainOpPlanId
          ? opCopy.mainOpPlanId
          : ({ _id: opCopy.mainOpPlanId } as unknown as OperationPlan);

      const updatePayload: Partial<OperationPlanCopy> = {
        isConflictsResolved,
        mainOpPlanId: mainOpPlan,
      };

      if (isConflictsResolved) {
        updatePayload.lastTimeResolved = new Date();
      } else if (opCopy.lastTimeResolved) {
        updatePayload.lastTimeResolved = opCopy.lastTimeResolved;
      }

      await this.operationPlanCopyRepository.update(id, updatePayload);

      const operationPlanWithImages =
        await this.fileService.processObjectAndDownloadImages(updatedOpPlan);
      updatedOpPlan = operationPlanWithImages.updatedOpPlan;

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(user);
      if (actorCtx) {
        const merged = updatedOpPlan as Partial<OperationPlanCopy>;
        const before = {
          title: opCopy.title,
          status: opCopy.status,
          year: opCopy.year,
          isConflictsResolved: opCopy.isConflictsResolved,
        };
        const after = {
          title: merged.title ?? opCopy.title,
          status: merged.status ?? opCopy.status,
          year: merged.year ?? opCopy.year,
          isConflictsResolved,
        };
        const changes = this.auditLogService.diffChanges(before, after, [
          'title',
          'status',
          'year',
          'isConflictsResolved',
        ]);
        const mainOpPlanIdStr =
          (mainOpPlan as OperationPlan)?._id?.toString?.() ??
          String(opCopy.mainOpPlanId ?? '');

        // Section changes are tracked at publish time (publishEditResult), where
        // the copy is diffed against the published plan. Per-save (autosave)
        // section deltas are unreliable, so we only log here when a real
        // field-level change occurred.
        if (changes.length) {
          this.auditLogService.logUpdate({
            entityType: EAuditEntity.OP_PLAN,
            entityId: id,
            entityName: merged.title ?? opCopy.title ?? id,
            actor: actorCtx.actor,
            ...(actorCtx.actorRoles?.length
              ? { actorRoles: actorCtx.actorRoles }
              : {}),
            metadata: this.opAuditMetadata({
              entityType,
              entityId,
              _id: id,
            }),
            changes,
            snapshot: {
              opPlanTitle: merged.title ?? opCopy.title,
              year: merged.year ?? opCopy.year,
              status: merged.status ?? opCopy.status,
              isOperationPlanCopy: true,
              mainOpPlanId: mainOpPlanIdStr,
              isConflictsResolved,
            },
          });
        }
      }

      return {
        id,
        ...updatedOpPlan,
      };
    } catch (error) {
      await transaction.rollback();
      this.logger.error('UPDATE_OP_PLAN_FAILED', error);
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  /**
   * The type decides which layout the renderer uses, so a plan materialized from
   * a template has to ask for its own: the legacy layouts are built around the
   * hardcoded structure and would render a template plan as a near-empty
   * document (AOP-6994). Entity type only splits the legacy pair — the template
   * layout is one route for every entity type.
   */
  private resolveOpPdfType(document: {
    entityType: EOperationPlanEntityType;
    legacyOpPlan?: boolean;
  }): EPdfType {
    if (document.legacyOpPlan === false) {
      return EPdfType.OPERATIONAL_PLAN_FROM_TEMPLATE;
    }

    return document.entityType === EOperationPlanEntityType.SUBSIDIARY
      ? EPdfType.SUBSIDIARY_OPERATIONAL_PLAN
      : EPdfType.OPERATIONAL_PLAN;
  }

  async saveOpPdf(documentId: string, token: string) {
    const document = await this.operationPlanRepository.findOne(documentId);
    const { fileName } = await this.pdfService.generatePDF(
      {
        documentId,
        filename: document.title,
        type: this.resolveOpPdfType(document),
        isCopy: false,
      },
      token,
    );
    await this.operationPlanRepository.update(documentId, {
      pdfFilename: 'generating',
    });

    return {
      fileName,
    };
  }

  async createAndAddStepsToOp(
    operationPlan: OperationPlan | OperationPlanCopy,
    transaction?: Transaction,
  ) {
    const existedStepsIds = (
      await this.workEntityStepRepository.findAll(transaction, {
        documentId: operationPlan._id.toString(),
      })
    ).map((step) => step.id);

    const entitiesSection: any = getEntitiesSection(
      operationPlan.sections,
    )?.section;

    if (existedStepsIds.length && entitiesSection?.entities) {
      const stepsFromOp = entitiesSection.entities
        .map((entity) => this.findStepsIds(entity))
        .flat();
      const stepsToDelete = existedStepsIds.filter(
        (stepId) => !stepsFromOp.includes(stepId),
      );

      await this.workEntityStepRepository.delete(
        {
          where: {
            id: {
              [Op.in]: stepsToDelete,
            },
          },
        },
        transaction,
      );
    }

    const modifiedEntities = [];
    if (entitiesSection?.entities) {
      for (const entity of entitiesSection.entities) {
        const modifiedEntity = await this.mapActivities(
          entity,
          operationPlan._id.toString(),
          transaction,
        );
        modifiedEntities.push(modifiedEntity);
      }
      const result =
        this.progressReportingService.updateActivitiesStatuses(
          modifiedEntities,
        );
      entitiesSection.entities = result as any;
    }

    return operationPlan.sections;
  }

  private PREVIOUS_ACTIVITY: IActivityEntity;

  private async mapActivities(
    entity: any,
    documentId: string,
    transaction: Transaction,
  ) {
    if (entity.type === 'STEP' && !entity.item) {
      if (this.PREVIOUS_ACTIVITY.item) {
        const step = await this.workEntityStepRepository.create(
          {
            documentId,
            workEntityId: this.PREVIOUS_ACTIVITY.item.id,
          },
          transaction,
        );
        entity.item = { id: step.id };
      }
    }

    // @TODO: remove EActivityType.ACTIVITY when ready
    if (entity.type === EActivityType.ACTIVITY || entity.type === 4) {
      this.PREVIOUS_ACTIVITY = entity;
    }

    if (entity.type !== 'STEP' && entity.children?.length) {
      const modifiedChildren = [];
      for (const child of entity.children) {
        const modifiedChild = await this.mapActivities(
          child,
          documentId,
          transaction,
        );
        modifiedChildren.push(modifiedChild);
      }
      entity.children = modifiedChildren;
    }

    return entity;
  }

  private emptyRichText(): object {
    return createEmptyRichText();
  }

  private findStepsIds(entity: any) {
    const ids = [];

    if (entity.type === 'STEP' && entity.item) {
      ids.push(entity.item.id);
    }

    if (entity.type !== 'STEP' && entity.children?.length) {
      const childrenIds = [];
      for (const child of entity.children) {
        const childIds = this.findStepsIds(child);
        childrenIds.push(...childIds);
      }
      ids.push(...childrenIds);
    }

    return ids;
  }

  async getOpPermissions(sessionUser: User, action: EPermissionAction) {
    const opPlanPermissions: {
      [key in EOperationPlanEntityType]: {
        [key in EPermissionAction]?: number[];
      };
    } = {
      [EOperationPlanEntityType.DEPARTMENT]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
      [EOperationPlanEntityType.DIVISION]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
      [EOperationPlanEntityType.SUBSIDIARY]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
    };

    if (!sessionUser.roles?.length) {
      return opPlanPermissions;
    }

    const opPlanEntityIds = await this.getUserOPPermissions(
      sessionUser,
      action,
    );

    if (
      !opPlanEntityIds.divisionIds.length &&
      !opPlanEntityIds.departmentIds.length &&
      !opPlanEntityIds.subsidiaryIds.length
    ) {
      return opPlanPermissions;
    }

    opPlanPermissions.Department[action].push(...opPlanEntityIds.departmentIds);

    opPlanPermissions.Division[action].push(...opPlanEntityIds.divisionIds);

    opPlanPermissions.Subsidiary[action].push(...opPlanEntityIds.subsidiaryIds);

    return opPlanPermissions;
  }

  async getOPPermissionsByActionsArray(
    sessionUser: User,
    actions: EPermissionAction[],
  ) {
    const opPlanPermissions: {
      [key in EOperationPlanEntityType]: {
        [key in EPermissionAction]?: number[];
      };
    } = {
      [EOperationPlanEntityType.DEPARTMENT]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
      [EOperationPlanEntityType.DIVISION]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
      [EOperationPlanEntityType.SUBSIDIARY]: {
        [EPermissionAction.CREATE_OP_PLAN]: [],
        [EPermissionAction.UPDATE_OP_PLAN]: [],
        [EPermissionAction.VIEW_OP_PLAN]: [],
        [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: [],
        [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: [],
      },
    };

    for (const action of actions) {
      const result = await this.getOpPermissions(sessionUser, action);
      opPlanPermissions.Division[action].push(...result.Division[action]);
      opPlanPermissions.Department[action].push(...result.Department[action]);
      opPlanPermissions.Subsidiary[action].push(...result.Subsidiary[action]);
    }

    return opPlanPermissions;
  }

  async getOPPermissionsByOpIds(
    user: User,
    opIds: string[],
    actions: EPermissionAction[] = [
      EPermissionAction.VIEW_OP_PLAN,
      EPermissionAction.UPDATE_OP_PLAN,
      EPermissionAction.REQUEST_DOCUMENT_REVIEW,
      EPermissionAction.REQUEST_EXECUTIVE_REVIEW,
    ],
  ) {
    const documents = await this.operationPlanRepository.findAllByIdsArr(
      opIds,
      {
        _id: 1,
        entityId: 1,
        entityType: 1,
        status: 1,
        year: 1,
      },
    );

    const entityGrants = await this.getOPPermissionsByActionsArray(
      user,
      actions,
    );

    const allowedEntities = {
      Division: Object.fromEntries(
        actions.map((a) => [a, new Set(entityGrants.Division[a] || [])]),
      ),
      Department: Object.fromEntries(
        actions.map((a) => [a, new Set(entityGrants.Department[a] || [])]),
      ),
      Subsidiary: Object.fromEntries(
        actions.map((a) => [a, new Set(entityGrants.Subsidiary[a] || [])]),
      ),
    };

    const result: Record<
      string,
      Partial<Record<EPermissionAction, boolean>>
    > = {};

    for (const doc of documents) {
      const perOp: Partial<Record<EPermissionAction, boolean>> = {};
      for (const action of actions) {
        const entitySet = allowedEntities[doc.entityType]?.[action] as
          | Set<number>
          | undefined;
        const entityAllowed = entitySet?.has(doc.entityId) ?? false;
        perOp[action] = this.canActOnDoc(user, action, doc, entityAllowed);
      }
      result[String(doc._id)] = perOp;
    }
    return result;
  }

  private canActOnDoc(
    user: User,
    action: EPermissionAction,
    doc: {
      status: EOperationPlanStatus;
      year: number;
      entityType: EOperationPlanEntityType;
    },
    entityAllowed: boolean,
  ): boolean {
    if (!entityAllowed) return false;
    if (action === EPermissionAction.VIEW_OP_PLAN) return true;

    const allowedByStatus = this.allowedStatusesFor(user, action);
    if (allowedByStatus.has(doc.status)) return true;
    return false;
  }

  private allowedStatusesFor(
    user: User,
    action: EPermissionAction,
  ): Set<EOperationPlanStatus> {
    const policy = this.roleStatusPolicy[action] || {};
    const union: Set<EOperationPlanStatus> = new Set();
    for (const r of user.roles ?? []) {
      const status = policy[r.role];
      if (status) status.forEach((s) => union.add(s));
    }
    return union;
  }

  private readonly roleStatusPolicy: Partial<
    Record<EPermissionAction, Partial<Record<ERole, Set<EOperationPlanStatus>>>>
  > = {
    [EPermissionAction.UPDATE_OP_PLAN]: {
      [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]: new Set([
        EOperationPlanStatus.DRAFT,
        EOperationPlanStatus.DEPARTMENT_REVIEW,
      ]),
      [ERole.DEPARTMENT_ADMINISTRATOR]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.PERSONAL_ASSISTANT]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.MANAGING_DIRECTOR]: new Set([
        EOperationPlanStatus.DRAFT,
        EOperationPlanStatus.DIVISION_REVIEW,
      ]),
      [ERole.DIVISION_ADMINISTRATOR]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.PLATFORM_ADMINISTRATOR]: new Set([
        EOperationPlanStatus.DRAFT,
        EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
      ]),
      [ERole.SUBSIDIARY_CEO]: new Set([
        EOperationPlanStatus.DRAFT,
        EOperationPlanStatus.SUBSIDIARY_REVIEW,
      ]),
      [ERole.SUBSIDIARY_ADMINISTRATOR]: new Set([EOperationPlanStatus.DRAFT]),
    },
    [EPermissionAction.REQUEST_DOCUMENT_REVIEW]: {
      [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]: new Set([
        EOperationPlanStatus.DRAFT,
      ]),
      [ERole.DEPARTMENT_ADMINISTRATOR]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.PERSONAL_ASSISTANT]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.MANAGING_DIRECTOR]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.DIVISION_ADMINISTRATOR]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.PLATFORM_ADMINISTRATOR]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.SUBSIDIARY_CEO]: new Set([EOperationPlanStatus.DRAFT]),
      [ERole.SUBSIDIARY_ADMINISTRATOR]: new Set([EOperationPlanStatus.DRAFT]),
    },
    [EPermissionAction.REQUEST_EXECUTIVE_REVIEW]: {
      [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]: new Set([
        EOperationPlanStatus.CLEARED,
      ]),
      [ERole.DEPARTMENT_ADMINISTRATOR]: new Set([EOperationPlanStatus.CLEARED]),
      [ERole.PERSONAL_ASSISTANT]: new Set([EOperationPlanStatus.CLEARED]),
      [ERole.MANAGING_DIRECTOR]: new Set([EOperationPlanStatus.CLEARED]),
      [ERole.DIVISION_ADMINISTRATOR]: new Set([EOperationPlanStatus.CLEARED]),
      [ERole.PLATFORM_ADMINISTRATOR]: new Set([EOperationPlanStatus.CLEARED]),
      [ERole.SUBSIDIARY_CEO]: new Set([EOperationPlanStatus.CLEARED]),
      [ERole.SUBSIDIARY_ADMINISTRATOR]: new Set([EOperationPlanStatus.CLEARED]),
    },
  };

  async getOPCopyByOPIdForEdit(
    mainOperationPlanId: string,
    userId: number,
    throwError = false,
  ): Promise<OperationPlanCopy> {
    const existsCopy =
      await this.operationPlanCopyRepository.getOPCopyByMainOpIdAndUserId(
        mainOperationPlanId,
        userId,
      );

    if (existsCopy && throwError) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.COPY_ALREADY_CREATED,
      );
    }

    return existsCopy;
  }

  async getOpCopyById(
    operationPlanId: string,
    userId: number,
    throwError = true,
  ): Promise<OperationPlanCopy> {
    const existsCopy =
      await this.operationPlanCopyRepository.getOPCopyByIdAndUserId(
        operationPlanId,
        userId,
      );

    if (!existsCopy && throwError) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    return existsCopy;
  }

  async editStart(
    id: string,
    user: User,
  ): Promise<TOperationPlanCopyWithEntity> {
    this.logger.log('OP_START_EDIT', {
      id,
      userId: user.id,
    });

    await this.assertMainNotArchivedById(id);

    let previouslyCreatedCopy = await this.getOPCopyByOPIdForEdit(id, user.id);

    if (previouslyCreatedCopy) {
      const operationPlanEntity = await this.getOpPlanEntity(
        previouslyCreatedCopy.entityType,
        previouslyCreatedCopy.entityId,
      );

      await this.operationPlanEventService.addUserToEditList(id, user.id);

      const operationPlanWithImages =
        await this.fileService.processObjectAndDownloadImages(
          previouslyCreatedCopy,
        );
      previouslyCreatedCopy =
        operationPlanWithImages.updatedOpPlan as OperationPlanCopy;

      return {
        id: previouslyCreatedCopy._id,
        ...previouslyCreatedCopy,
        [String(previouslyCreatedCopy.entityType).toLowerCase()]:
          operationPlanEntity,
      } as unknown as TOperationPlanCopyWithEntity;
    }

    const operationPlan = await this.getOPById(id, true);
    const {
      entityType,
      entityId,
      year,
      title,
      status,
      sections,
      templateId,
      legacyOpPlan,
    } = operationPlan;

    await this.operationPlanCopyRepository.create({
      entityType,
      entityId,
      year,
      title,
      status,
      sections,
      // Frozen fork-time ancestor for 3-way conflict detection (AOP-3677).
      // Same source as `sections` at creation; the user edits `sections`
      // afterwards while `baseSections` stays put.
      baseSections: sections,
      createdByUser: user.id,
      mainOpPlanId: new Types.ObjectId(id),
      templateId,
      legacyOpPlan,
    });

    await this.operationPlanEventService.addUserToEditList(id, user.id);
    let newCopy = await this.getOPCopyByOPIdForEdit(id, user.id);
    await this.operationPlanRepository.pushCopyIdToOPCopies(
      id,
      newCopy._id as unknown as ObjectId,
    );

    this.logger.log('OP_START_EDIT_OP_COPY_CREATED', {
      id,
      userId: user.id,
      newCopyId: newCopy?._id.toString(),
    });

    const operationPlanEntity = await this.getOpPlanEntity(
      operationPlan.entityType,
      operationPlan.entityId,
    );

    const operationPlanWithImages =
      await this.fileService.processObjectAndDownloadImages(newCopy);
    newCopy = operationPlanWithImages.updatedOpPlan as OperationPlanCopy;

    return {
      id: newCopy._id,
      ...newCopy,
      [String(operationPlan.entityType).toLowerCase()]: operationPlanEntity,
    } as unknown as TOperationPlanCopyWithEntity;
  }

  async getChanges(
    operationPlanCopyId: string,
    user: User,
  ): Promise<DiffResult[]> {
    const opCopy = await this.getOpCopyById(operationPlanCopyId, user.id);
    const mainOperationPlan = await this.getOPById(
      opCopy.mainOpPlanId.toString(),
      true,
    );

    return this.findSectionConflictsWithDateCheck(mainOperationPlan, opCopy);
  }

  async checkIfMainOpWasUpdated(operationPlanCopyId: string, user: User) {
    const opCopy = await this.getOpCopyById(operationPlanCopyId, user.id, true);
    const mainOp = await this.getOPById(opCopy.mainOpPlanId.toString(), true);
    const [lastEditor] = await this.userService.getBaseDataByIds([
      mainOp.changedByUser as number,
    ]);

    if (!opCopy.lastTimeResolved) {
      const updated = dayjs(mainOp.updatedAt).set('milliseconds', 0);
      const create = dayjs(opCopy.createdAt).set('milliseconds', 0);
      if (create.isBefore(updated)) {
        return lastEditor ?? null;
      }
    } else {
      if (new Date(opCopy.lastTimeResolved) <= new Date(mainOp.updatedAt)) {
        return lastEditor ?? null;
      }
    }

    return null;
  }

  async editCancel(id: string, user: User): Promise<void> {
    this.logger.log('OP_CANCEL_EDIT', {
      id,
      userId: user.id,
    });

    const existsCopy = await this.getOpCopyById(id, user.id, true);
    await this.assertMainNotArchivedById(existsCopy.mainOpPlanId.toString());

    await this.operationPlanCopyRepository.getOPCopyByMainOpIdAndUserId(
      id,
      user.id,
    );

    await this.operationPlanEventService.removeUserFromEditList(
      existsCopy.mainOpPlanId.toString(),
      user.id,
    );

    await this.operationPlanRepository.pullCopyIdFromOPCopies(
      existsCopy.mainOpPlanId.toString(),
      existsCopy._id as unknown as ObjectId,
    );
    await this.workEntityStepRepository.delete({ where: { documentId: id } });
    await this.operationPlanCommentService.discardDraftsForCopy(id);
    await this.operationPlanCopyRepository.delete(id);

    this.logger.log('OP_EDIT_CANCELED', {
      id,
      userId: user.id,
      existsCopyId: existsCopy?.id,
      mainOpPlanId: existsCopy?.mainOpPlanId,
    });
  }

  async editClose(id: string, user: User): Promise<void> {
    const copy = await this.getOpCopyById(id, user.id, true);
    if (copy.createdByUser !== user.id) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }
    await this.assertMainNotArchivedById(copy.mainOpPlanId.toString());
    const { entityType, entityId } = copy;
    await this.checkOPermissions(
      user,
      entityId,
      entityType,
      EPermissionAction.UPDATE_OP_PLAN,
    );

    const mainOperationPlanId = copy.mainOpPlanId.toString();
    const main = await this.getOPById(mainOperationPlanId, true);
    const differences = compareObjects(main, copy);

    if (!differences?.length) {
      await this.operationPlanEventService.removeUserFromEditList(
        mainOperationPlanId,
        user.id,
      );
      await this.operationPlanRepository.pullCopyIdFromOPCopies(
        mainOperationPlanId,
        new Types.ObjectId(id),
      );
      await this.workEntityStepRepository.delete({ where: { documentId: id } });
      await this.operationPlanCommentService.discardDraftsForCopy(id);
      await this.operationPlanCopyRepository.delete(id);
    }
  }

  async getCopiesByOpId(id: string) {
    return this.operationPlanCopyRepository.getCopiesByDocumentId(id);
  }

  async discardUnchangedCopiesForUser(
    documentId: string,
    userId: number,
  ): Promise<void> {
    const copies =
      await this.operationPlanCopyRepository.getCopiesByDocumentId(documentId);
    const userCopy = copies.find((copy) => copy.createdByUser === userId);
    if (!userCopy) return;

    const main = await this.getOPById(documentId, true);
    await this.discardCopyIfUnchanged(documentId, main, userCopy);
  }

  /**
   * Discards every copy of the plan that is byte-identical to the main
   * document, whoever opened it (AOP-6974). An untouched copy is a viewer, not
   * an editor: leaving other people's untouched copies in place made
   * approve/reject report "someone is still editing" with no way for the
   * reviewer to clear it — the plan stayed stuck in review until that person
   * happened to close the tab. Copies with real changes are left alone, so the
   * check still protects work in progress.
   */
  async discardAllUnchangedCopies(documentId: string): Promise<void> {
    const copies =
      await this.operationPlanCopyRepository.getCopiesByDocumentId(documentId);
    if (!copies.length) {
      return;
    }

    const main = await this.getOPById(documentId, true);
    for (const copy of copies) {
      await this.discardCopyIfUnchanged(documentId, main, copy);
    }
  }

  private async discardCopyIfUnchanged(
    documentId: string,
    main: object,
    copy: OperationPlanCopy,
  ): Promise<void> {
    const differences = compareObjects(main, copy);
    if (differences?.length) {
      return;
    }

    const copyId = (copy._id as Types.ObjectId).toString();
    await this.operationPlanEventService.removeUserFromEditList(
      documentId,
      String(copy.createdByUser),
    );
    await this.operationPlanRepository.pullCopyIdFromOPCopies(
      documentId,
      copy._id as Types.ObjectId,
    );
    await this.workEntityStepRepository.delete({
      where: { documentId: copyId },
    });
    await this.operationPlanCommentService.discardDraftsForCopy(copyId);
    await this.operationPlanCopyRepository.delete(copyId);
  }

  async publishEditResult(
    id: string,
    user: User,
  ): Promise<OperationPlan & { generatePDF: boolean }> {
    const transaction = await this.sequelize.transaction();
    try {
      const copy = await this.getOpCopyById(id, user.id, true);
      if (copy.createdByUser !== user.id) {
        throw new NotFoundException(
          OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
        );
      }

      const { entityType, entityId } = copy;
      const mainOperationPlanId = copy.mainOpPlanId.toString();

      await this.assertMainNotArchivedById(mainOperationPlanId);

      await this.checkOPermissions(
        user,
        entityId,
        entityType,
        EPermissionAction.UPDATE_OP_PLAN,
      );

      const mainOp = await this.getOPById(mainOperationPlanId, true);

      const diffBetweenTwoVersions = this.findSectionConflictsWithDateCheck(
        mainOp,
        copy,
      );

      if (diffBetweenTwoVersions.length) {
        throw new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.OP_CAN_NOT_BE_PUBLISHED_AUTOMATICALLY,
        );
      }

      // Auto-merge sections only the published version changed into the copy,
      // so this wholesale republish never reverts another user's
      // untouched-by-me sections (AOP-3677). Only meaningful with a fork-time
      // base; legacy copies without one are still gated by the 2-way check
      // above, which blocks on any divergence and forces manual resolution.
      if (hasSections(copy.baseSections)) {
        const { merged } = detectSectionConflicts(
          copy.baseSections,
          mainOp.sections,
          copy.sections,
        );
        copy.sections = merged as unknown as typeof copy.sections;
      }

      const changesInMainOp = compareObjects(mainOp, copy);
      if (!changesInMainOp?.length) {
        // No section content changed. A comment-only publish still needs its
        // draft comments promoted; otherwise discard the unchanged copy. We do
        // NOT bump `publishedAt` here so other editors are not forced into the
        // "New Version Published" / conflict flow for a comment-only change.
        const draftCommentDocs =
          await this.operationPlanCommentRepository.findDraftCommentsForCopy(
            mainOperationPlanId,
            id,
          );

        await this.operationPlanEventService.removeUserFromEditList(
          mainOperationPlanId,
          user.id,
        );
        await this.operationPlanRepository.pullCopyIdFromOPCopies(
          mainOperationPlanId,
          new Types.ObjectId(id),
        );
        await this.workEntityStepRepository.delete({
          where: { documentId: id },
        });

        if (draftCommentDocs.length) {
          await this.operationPlanCommentService.promoteDraftsForCopy(
            id,
            mainOperationPlanId,
          );
        } else {
          await this.operationPlanCommentService.discardDraftsForCopy(id);
        }

        await this.operationPlanCopyRepository.delete(id);
        await transaction.rollback();

        if (draftCommentDocs.length) {
          try {
            await this.operationPlanCommentNotificationService.handleCommentsFirstPublished(
              mainOperationPlanId,
              draftCommentDocs as Record<string, unknown>[],
            );
          } catch (err) {
            this.logger.error('COMMENT_NOTIFY_FIRST_PUBLISH_FAILED', {
              planId: mainOperationPlanId,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }

        return { ...mainOp, generatePDF: false } as OperationPlan & {
          generatePDF: boolean;
        };
      }

      const processObjectAndUploadImagesResp =
        await this.fileService.processObjectAndUploadImages(copy);

      const newImageUrls = processObjectAndUploadImagesResp.newImageUrls;
      let updatedOpPlan = processObjectAndUploadImagesResp.updatedOpPlan;

      await this.removeUnusedOpPlanImages(
        newImageUrls,
        copy.mainOpPlanId.toString(),
      );

      await this.operationPlanImageRepository.insertMany(
        newImageUrls.map((url) => {
          return {
            url,
            operationPlanId: mainOperationPlanId,
          } as OperationPlanImage;
        }),
      );

      delete updatedOpPlan?._id;

      // Save the current state of the plan before updating
      const previousOpPlan = { ...mainOp };

      updatedOpPlan = await this.updateOpAndRelatedEntity(
        mainOperationPlanId,
        updatedOpPlan,
        user.id,
      );
      delete updatedOpPlan?._id;

      // update upsertObjectivesActivitiesHierarchy in section4
      await this.upsertObjectivesActivitiesHierarchy(
        mainOperationPlanId,
        updatedOpPlan,
        user.id,
        transaction,
      );

      let activitiesChanged = false;
      await this.workEntityService.unAssignWorkEntitiesFromOP(
        mainOperationPlanId,
        transaction,
      );
      const usedWorkEntities = this.findWorkEntityIds(copy);
      if (usedWorkEntities.length) {
        await this.workEntityService.assignWorkEntityToOP(
          usedWorkEntities,
          mainOperationPlanId,
          transaction,
        );
        activitiesChanged = true;
      } else {
        // handle deleted work entities
        const existingWorkEntities = this.findWorkEntityIds(mainOp);
        if (existingWorkEntities.length) {
          activitiesChanged = true;
        }
      }

      await this.objectiveService.unAssignObjectiveFromOP(
        mainOperationPlanId,
        null,
        transaction,
      );

      const usedObjectives = this.getObjectiveItemsId(updatedOpPlan);

      if (usedObjectives.length) {
        await this.objectiveService.assignObjectiveToOP(
          usedObjectives,
          mainOperationPlanId,
          transaction,
        );
      }

      await this.operationPlanToMeasureService.unassignMeasureFromOP(
        mainOperationPlanId,
        null,
        transaction,
      );
      const usedMeasures = this.collectMeasureIds(copy);

      if (usedMeasures.length) {
        await this.operationPlanToMeasureService.assignMeasureToOP(
          usedMeasures,
          mainOperationPlanId,
          transaction,
        );
      }

      try {
        await this.updateDashBoardData();
      } catch (error) {
        this.logger.error('Error updating dashboard data:', error);
      }

      await this.operationPlanEventService.removeUserFromEditList(
        mainOperationPlanId,
        user.id,
      );

      this.operationPlanEventService.emitDocumentUpdate(
        getOPOnEditEventKey(mainOperationPlanId),
        {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
        },
      );

      await this.operationPlanRepository.update(mainOperationPlanId, {
        publishedAt: new Date(),
      });

      await this.operationPlanRepository.pullCopyIdFromOPCopies(
        mainOperationPlanId,
        new Types.ObjectId(id),
      );
      await this.workEntityStepRepository.delete(
        { where: { documentId: id } },
        transaction,
      );
      await this.operationPlanCopyRepository.delete(id);

      if (activitiesChanged) {
        // Handle activity name changes for duplicate detection
        await this.activityDuplicateDetectionService.handleActivityNameChanges(
          previousOpPlan as OperationPlan,
          updatedOpPlan as OperationPlan,
          transaction,
        );
      }
      // Re-run the duplicate detection
      await this.activityDuplicateDetectionService.findDuplicateActivities(
        mainOperationPlanId,
        transaction,
      );

      const operationPlanWithImages =
        await this.fileService.processObjectAndDownloadImages(updatedOpPlan);
      updatedOpPlan = operationPlanWithImages.updatedOpPlan;

      await transaction.commit();

      const actorCtx = await this.auditActorContext.forUser(user);
      if (actorCtx) {
        // Section changes are computed once, at publish, from the stable
        // main-vs-copy structural diff (volatile _id/uid already ignored).
        const updatedSections = collectChangedSectionLabelsFromDiffs(
          changesInMainOp,
          (mainOp as OperationPlan)?.sections,
          (copy as OperationPlanCopy)?.sections,
        );
        const before = {
          title: previousOpPlan.title,
          status: previousOpPlan.status,
          year: previousOpPlan.year,
        };
        const after = {
          title: copy.title ?? previousOpPlan.title,
          status: copy.status ?? previousOpPlan.status,
          year: copy.year ?? previousOpPlan.year,
        };
        const changes = this.auditLogService.diffChanges(before, after, [
          'title',
          'status',
          'year',
        ]);
        this.auditLogService.logUpdate({
          entityType: EAuditEntity.OP_PLAN,
          entityId: mainOperationPlanId,
          entityName: copy.title ?? previousOpPlan.title ?? mainOperationPlanId,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: this.opAuditMetadata({
            entityType,
            entityId,
            _id: mainOperationPlanId,
          }),
          changes,
          ...(updatedSections ? { extra: { updatedSections } } : {}),
          snapshot: {
            opPlanTitle: copy.title ?? previousOpPlan.title,
            year: copy.year ?? previousOpPlan.year,
            status: copy.status ?? previousOpPlan.status,
            isOperationPlanCopy: false,
            mainOpPlanId: mainOperationPlanId,
          },
        });
      }

      const draftCommentDocs =
        await this.operationPlanCommentRepository.findDraftCommentsForCopy(
          mainOperationPlanId,
          id,
        );
      await this.operationPlanCommentService.promoteDraftsForCopy(
        id,
        mainOperationPlanId,
      );

      try {
        await this.operationPlanCommentNotificationService.handleCommentsFirstPublished(
          mainOperationPlanId,
          draftCommentDocs as Record<string, unknown>[],
        );
      } catch (err) {
        this.logger.error('COMMENT_NOTIFY_FIRST_PUBLISH_FAILED', {
          planId: mainOperationPlanId,
          error: err instanceof Error ? err.message : String(err),
        });
      }

      return {
        id: mainOperationPlanId,
        ...updatedOpPlan,
        generatePDF: true,
      } as OperationPlan & { generatePDF: boolean };
    } catch (error) {
      await transaction.rollback();
      this.logger.error('PUBLISH_FAILED', error);
      throw new HttpException(error?.response, error?.status || 500);
    }
  }

  async getOPTitlesArr(opIds: string[]) {
    const opPlans = await this.operationPlanRepository.getOPTitles(opIds);
    return opPlans.map((op) => op.title);
  }

  /**
   * Fetches the `departmentId → divisionId` map for the department-scoped rows
   * across the collected dashboard datasets, in a single query, to backfill the
   * parent `division_id` on department rows (AOP-6797). Departments missing a
   * division (or absent from the DB) are omitted.
   */
  private async buildDepartmentDivisionMap(
    rows: {
      entity_type?: string;
      entity_id?: number;
      department_id?: number | null;
    }[],
  ): Promise<Map<number, number>> {
    const departmentIds = collectDashboardDepartmentIds(rows);
    if (!departmentIds.length) {
      return new Map();
    }
    const departments = await this.departmentService.getAllByIds(departmentIds);
    return new Map(
      departments
        .filter((d) => typeof d.divisionId === 'number')
        .map((d) => [d.id, d.divisionId]),
    );
  }

  private async updateDashBoardData() {
    const data = await this.operationPlanRepository.collectDashboardData();
    const itemsData =
      await this.operationPlanRepository.collectDashboardItemsData();
    const objectivesData =
      await this.operationPlanRepository.collectDashboardObjectivesData();
    // Resolve each department's parent division once, so department-scoped rows
    // carry both department_id and division_id (AOP-6797 downstream-BI fix).
    const deptDivisionMap = await this.buildDepartmentDivisionMap([
      ...data,
      ...itemsData,
      ...objectivesData,
    ]);
    // Op-title → tier.id map for the BI rollup dual-write (AOP-6963): tier_id is
    // written alongside the four booleans, resolved once for the whole batch.
    const tierIdByTitle =
      await this.assessmentLevelService.getOpTitleToTierIdMap();
    // Objective assessment_level id → tier.id, for the objective rollup's
    // resolved tier_id columns (AOP-6963 Phase 3).
    const tierIdByObjectiveLevelId =
      await this.assessmentLevelService.getObjectiveIdToTierIdMap();

    await this.dashboardDataRepository.clearCollection();
    await this.dashboardDataRepository.bulkCreate(
      data.map((d) => {
        const tiers = d.tier ?? [];
        const manPower =
          d.manpower?.map((m) => m.id)?.filter((m) => typeof m === 'number') ??
          [];

        const { departmentId, divisionId } = resolveDashboardOrgIds(
          d.entity_type,
          d.entity_id,
          d.department_id,
          deptDivisionMap,
        );
        return {
          opplan_id: d.opplan_id.toString(),
          created_at: d.created_at ? new Date(d.created_at) : undefined,
          status: d.status,
          title: d.title,
          year: d.year,
          entity_type: d.entity_type,
          entity_id: d.entity_id,
          division_id: divisionId,
          department_id: departmentId,
          activity_id: d.activity_id,
          step_id: d.step_id,
          step_name: d.step_name,
          step_budget: d.step_budget,
          budget_spent: d.budget_spent,
          step_status: d.step_status,
          manpower_ids: manPower,
          tier_1: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_1),
          tier_25: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2_5),
          tier_2: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2),
          tier_3: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_3),
          tier_id: resolveTierId(tiers, tierIdByTitle),
          target_date: d.target_date ? new Date(d.target_date) : undefined,
          timeline: d.timeline,
          total_expenses: d.total_expenses,
        };
      }),
    );

    await this.dashboardItemsDataRepository.clearCollection();
    await this.dashboardItemsDataRepository.bulkCreate(
      itemsData.map((i) => {
        const tiers = i.tier ?? [];

        const { departmentId, divisionId } = resolveDashboardOrgIds(
          i.entity_type,
          i.entity_id,
          i.department_id,
          deptDivisionMap,
        );
        return {
          status: i.status,
          opplan_id: i.opplan_id.toString(),
          title: i.title,
          year: i.year,
          entity_type: i.entity_type,
          entity_id: i.entity_id,
          division_id: divisionId,
          department_id: departmentId,
          parent_object_id: i.parent_object_id,
          object_id: i.object_id,
          object_name: i.object_name,
          object_budget: i.object_budget,
          object_status: i.object_status,
          step_count: i.step_count,
          // The collector already emits the string label (INITIATIVE/…); the
          // former numeric $switch was dead once the projection stringified it.
          type: i.type,
          tier_1: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_1),
          tier_25: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2_5),
          tier_2: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_2),
          tier_3: tiers.some((t) => t.title === EAssessmentLevelOP.TIER_3),
          tier_id: resolveTierId(tiers, tierIdByTitle),
        };
      }),
    );

    await this.dashboardObjectiveDataRepository.clearCollection();
    await this.dashboardObjectiveDataRepository.bulkCreate(
      objectivesData.map((o) => {
        const { departmentId, divisionId } = resolveDashboardOrgIds(
          o.entity_type,
          o.entity_id,
          o.department_id,
          deptDivisionMap,
        );

        return {
          opplan_id: o.opplan_id.toString(),
          created_at: o.created_at,
          status: o.status,
          title: o.title,
          year: o.year,
          entity_type: o.entity_type,
          entity_id: o.entity_id,
          department_id: departmentId,
          division_id: divisionId,
          main_objective_id: o.main_objective_id,
          main_objective_name: o.main_objective_name,
          main_objective_tier: o.main_objective_tier,
          main_objective_tier_id: resolveObjectiveTierId(
            o.main_objective_tier,
            tierIdByObjectiveLevelId,
          ),
          child_objective_id: o.child_objective_id,
          child_objective_name: o.child_objective_name,
          child_objective_tier: o.child_objective_tier,
          child_objective_tier_id: resolveObjectiveTierId(
            o.child_objective_tier,
            tierIdByObjectiveLevelId,
          ),
          child_objective_key_activities_count:
            o.child_objective_key_activities_count,
          child_objective_initiatives_count:
            o.child_objective_initiatives_count,
          child_objective_programmes_count: o.child_objective_programmes_count,
          child_objective_activities_count: o.child_objective_activities_count,
          child_objective_projects: o.child_objective_projects,
        };
      }),
    );

    await this.stuUserActivitiesRepository.clearCollection();
    await this.stuUserActivitiesRepository.fillData();

    await this.stuTableInfoRepository.clearCollection();
    await this.stuTableInfoRepository.fillData();

    await this.stuInternalActivitiesRepository.clearCollection();
    await this.stuInternalActivitiesRepository.fillData();

    await this.stuExternalActivitiesRepository.clearCollection();
    await this.stuExternalActivitiesRepository.fillData();

    await this.hdExternalActivitiesRepository.clearCollection();
    await this.hdExternalActivitiesRepository.fillData();

    await this.hdItemsDataRepository.clearCollection();
    await this.hdItemsDataRepository.fillData();

    await this.hdOtherActivitiesRepository.clearCollection();
    await this.hdOtherActivitiesRepository.fillData();

    await this.hdTopInfoRepository.clearCollection();
    await this.hdTopInfoRepository.fillData();

    await this.hdTotalActivitiesRepository.clearCollection();
    await this.hdTotalActivitiesRepository.fillData();

    await this.hdTableInfoRepository.clearCollection();
    await this.hdTableInfoRepository.fillData();

    await this.mdExternalActivitiesRepository.clearCollection();
    await this.mdExternalActivitiesRepository.fillData();

    await this.mdOtherActivitiesRepository.clearCollection();
    await this.mdOtherActivitiesRepository.fillData();

    await this.mdTotalActivitiesRepository.clearCollection();
    await this.mdTotalActivitiesRepository.fillData();

    await this.mdItemsDataRepository.clearCollection();
    await this.mdItemsDataRepository.fillData();

    await this.mdTableInfoRepository.clearCollection();
    await this.mdTableInfoRepository.fillData();

    await this.mdTopInfoRepository.clearCollection();
    await this.mdTopInfoRepository.fillData();

    await this.exItemsDataRepository.clearCollection();
    await this.exItemsDataRepository.fillData();

    await this.exGeneralMetricsRepository.clearCollection();
    await this.exGeneralMetricsRepository.fillData();

    await this.exTopInfoRepository.clearCollection();
    await this.exTopInfoRepository.fillData();

    await this.hdObjectiveRepository.clearCollection();
    await this.hdObjectiveRepository.fillData();

    await this.mdObjectiveRepository.clearCollection();
    await this.mdObjectiveRepository.fillData();
  }

  async getYearsForFilter(dto: GetYearsForFilterQueryDto): Promise<number[]> {
    if (!dto.all) {
      const opPlans = await this.operationPlanRepository.findAll();
      const years = opPlans.map((op) => op.year);

      return [...new Set(years)].sort();
    } else {
      const years = this.getAllowedOpYears();
      return [...new Set(years)].sort();
    }
  }

  async getEditingUsers(
    operationPlanId: string,
    excludeUserId: number,
  ): Promise<TUserBase[]> {
    const userIds = (await this.redisService.getEditingUsers(operationPlanId))
      .map((id: string) => Number(id))
      .filter((id) => id !== excludeUserId);

    if (userIds.length) {
      return this.userService.getBaseDataByIds(userIds);
    }

    return [];
  }

  async uploadAttachment(
    files: Array<Express.Multer.File>,
    documentId: string,
    user: User,
  ) {
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }
    this.assertNotArchived(document);
    await this.checkOPermissions(
      user,
      document.entityId,
      document.entityType,
      EPermissionAction.UPDATE_OP_PLAN,
    );

    const savedFilesCount = await this.opAttachmentRepository.count({
      documentId,
    });
    if (savedFilesCount + files.length > 10) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.CANNOT_UPLOAD_MORE_ATTACHMENTS,
      );
    }

    const filesToUpload = files.map((file) => {
      const path = `${new Date().getTime()}-${file.originalname}`;
      return {
        path,
        file,
      };
    });

    await this.fileService.uploadAttachments(filesToUpload);

    const filesToSave = filesToUpload.map((item) => ({
      documentId,
      path: item.path,
      mimeType: item.file.mimetype,
      filename: item.file.originalname,
    }));

    await this.opAttachmentRepository.bulkCreate(filesToSave);

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      for (const f of filesToSave) {
        this.auditLogService.logAction({
          entityType: EAuditEntity.FILE,
          entityId: f.path,
          entityName: document.title,
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: this.opAuditMetadata({
            entityType: document.entityType,
            entityId: document.entityId,
            _id: documentId,
          }),
          actionType: EAuditAction.UPLOAD,
          extra: {
            mimeType: f.mimeType,
            opPlanTitle: document.title,
            fileName: f.filename,
          },
        });
      }
    }

    return this.opAttachmentRepository.findAllByOpId(documentId);
  }

  async downloadAttachment(attachmentId: number, user: User) {
    const attachment = await this.opAttachmentRepository.findOne(attachmentId);
    if (!attachment) {
      new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.ATTACHMENT_NOT_FOUND,
      );
    }

    const document = await this.operationPlanRepository.findOne(
      attachment.documentId,
    );
    if (!document) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW_OP_PLAN,
    );
    if (
      !opPlanEntityIds.divisionIds.length &&
      !opPlanEntityIds.departmentIds.length
    ) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.FORBIDDEN_TO_GET_ATTACHMENT,
      );
    }

    if (
      document.entityType === EOperationPlanEntityType.DEPARTMENT &&
      !opPlanEntityIds.departmentIds.includes(document.entityId)
    ) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.FORBIDDEN_TO_GET_ATTACHMENT,
      );
    }

    if (
      document.entityType === EOperationPlanEntityType.DIVISION &&
      !opPlanEntityIds.divisionIds.includes(document.entityId)
    ) {
      throw new ForbiddenException(
        OPERATION_PLAN_ERROR_VOCABULARY.FORBIDDEN_TO_GET_ATTACHMENT,
      );
    }

    const { stream } = await this.fileService.downloadAttachmentFromS3(
      attachment.path,
    );

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logAction({
        entityType: EAuditEntity.FILE,
        entityId: String(attachmentId),
        entityName: document.title,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.opAuditMetadata({
          entityType: document.entityType,
          entityId: document.entityId,
          _id: attachment.documentId,
        }),
        actionType: EAuditAction.DOWNLOAD,
        extra: {
          mimeType: attachment.mimeType,
          opPlanTitle: document.title,
          fileName: attachment.filename,
        },
      });
    }

    return {
      stream,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
    };
  }

  async getAttachmentList(documentId: string, user: User) {
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    const opPlanEntityIds = await this.getUserOPPermissions(
      user,
      EPermissionAction.VIEW_OP_PLAN,
    );
    if (
      !opPlanEntityIds.divisionIds.length &&
      !opPlanEntityIds.departmentIds.length
    ) {
      return [];
    }

    if (
      document.entityType === EOperationPlanEntityType.DIVISION &&
      !opPlanEntityIds.divisionIds.includes(document.entityId)
    ) {
      return [];
    }

    if (
      document.entityType === EOperationPlanEntityType.DEPARTMENT &&
      !opPlanEntityIds.departmentIds.includes(document.entityId)
    ) {
      return [];
    }

    return this.opAttachmentRepository.findAllByOpId(documentId);
  }

  async deleteAttachment(attachmentId: number, user: User) {
    const attachment = await this.opAttachmentRepository.findOne(attachmentId);
    if (!attachment) {
      new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.ATTACHMENT_NOT_FOUND,
      );
    }

    const document = await this.operationPlanRepository.findOne(
      attachment.documentId,
    );
    if (!document) {
      throw new NotFoundException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_NOT_FOUND,
      );
    }

    this.assertNotArchived(document);

    await this.checkOPermissions(
      user,
      document.entityId,
      document.entityType,
      EPermissionAction.UPDATE_OP_PLAN,
    );

    await this.fileService.deleteAttachmentFromS3(attachment.path);
    await this.opAttachmentRepository.delete({ where: { id: attachmentId } });

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logAction({
        entityType: EAuditEntity.FILE,
        entityId: String(attachmentId),
        entityName: document.title,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.opAuditMetadata({
          entityType: document.entityType,
          entityId: document.entityId,
          _id: attachment.documentId,
        }),
        actionType: EAuditAction.DELETE,
        extra: {
          mimeType: attachment.mimeType,
          opPlanTitle: document.title,
          fileName: attachment.filename,
        },
      });
    }
  }

  @Cron('0 */6 * * *')
  async handleNotActiveEditCron() {
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

    const removedCopies =
      await this.operationPlanCopyRepository.removeOPCopies(threeDaysAgo);

    await this.cleanupRemovedCopyArtifacts(removedCopies);
  }

  async discardAllCopiesForOp(opId: string): Promise<number> {
    const removedCopies =
      await this.operationPlanCopyRepository.removeOPCopiesByMainOpId(opId);

    await this.cleanupRemovedCopyArtifacts(removedCopies);

    return removedCopies.length;
  }

  private async cleanupRemovedCopyArtifacts(
    removedCopies: Array<{
      _id: ObjectId | Types.ObjectId;
      mainOpPlanId: ObjectId | Types.ObjectId;
    }>,
  ) {
    if (!removedCopies.length) {
      return;
    }

    for (const removedCopy of removedCopies) {
      await this.operationPlanRepository.pullCopyIdFromOPCopies(
        removedCopy.mainOpPlanId.toString(),
        removedCopy._id,
      );
      await this.workEntityStepRepository.delete({
        where: { documentId: removedCopy._id.toString() },
      });
    }

    const images = await this.operationPlanImageRepository.removeOPImages(
      removedCopies.map((copy) => copy._id.toString()),
    );
    if (images.length) {
      for (const image of images) {
        await Promise.all([
          this.operationPlanImageRepository.delete(String(image._id)),
          this.fileService.deleteImageFromS3(image.url),
        ]);
      }
    }
  }

  async manpowerMigrate() {
    await this.operationPlanRepository.migrateManpower();
    return 'Success';
  }

  async delete(id: string, data: DeleteOperationPlanDto, sessionUser?: User) {
    const { entityType, entityId } = data;

    await this.assertMainNotArchivedById(id);

    const existingPlan = await this.operationPlanRepository.findOne(id);
    await this.operationPlanRepository.delete(id);
    const existing = await this.operationPlanRepository.getOPYearsByEntity(
      entityId,
      entityType,
    );
    if (existing.length === 0) {
      await this.changeHasOpFlag(entityType, entityId, false);
    }

    try {
      await this.updateDashBoardData();
    } catch (error) {
      this.logger.error('Error updating dashboard data:', error);
    }

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      this.auditLogService.logDelete({
        entityType: EAuditEntity.OP_PLAN,
        entityId: id,
        entityName: existingPlan?.title ?? id,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.opAuditMetadata({ entityType, entityId, _id: id }),
        snapshot: {
          entityType,
          entityId,
          year: existingPlan?.year,
          status: existingPlan?.status,
          opPlanTitle: existingPlan?.title,
        },
      });
    }
  }

  async upsertObjectivesActivitiesHierarchy(
    id: string,
    updatedOpPlan: OperationPlan | OperationPlanCopy,
    changedByUser: number | CreatedByUser,
    transaction?: Transaction,
  ) {
    const entitiesResolved = getEntitiesSection(updatedOpPlan.sections);
    if (!entitiesResolved) {
      return;
    }
    const entitiesSection: any = entitiesResolved.section;

    const entities = entitiesSection.entities as IActivityEntity[];

    const objectivesActivities =
      this.buildObjectivesActivitiesLinksMap(entities);
    const objectiveIds = objectivesActivities.map((item) => item.objectiveId);
    const objectives =
      await this.objectiveService.getObjectivesHierarchyFromBottomToTop(
        objectiveIds,
        transaction,
      );

    const objectviesActivitiesHierarchy =
      this.buildObjectivesActivitiesHierarchy(objectives, objectivesActivities);

    entitiesSection.objectviesActivitiesHierarchy =
      objectviesActivitiesHierarchy;

    await this.updateOpAndRelatedEntity(id, updatedOpPlan, changedByUser);
    return;
  }

  private buildObjectivesActivitiesLinksMap(
    entities: IActivityEntity[],
  ): IObjectiveActivityEntity[] {
    const result = [];

    function traverse(list: IActivityEntity[]) {
      for (const entity of list) {
        if (entity.type !== 'UNIT' && entity.item && entity.objective) {
          result.push({
            entityId: entity.item.id,
            entityName:
              entity.item.name ||
              (entity.type === 'STEP' && entity.description),
            objectiveId: entity.objective.id,
            objectiveName: entity.objective.name,
            type: entity.type,
          });
        }

        if (entity.children && entity.children.length) {
          traverse(entity.children);
        }
      }
    }

    traverse(entities);
    return result;
  }

  private buildObjectivesActivitiesHierarchy(
    objectives: ObjectiveForObjectivesActivitiesHierarchy[],
    activitiesObjectives: IObjectiveActivityEntity[],
  ): IObjectiveActivityNode[] {
    const nodes = new Map<number, IObjectiveActivityNode>();
    for (const o of objectives) {
      nodes.set(o.id, {
        id: o.id,
        name: o.name,
        tierId: o.tierId,
        children: [],
      });
    }
    for (const o of objectives) {
      if (o.parentId !== null) {
        nodes.get(o.parentId)!.children.push(nodes.get(o.id)!);
      }
    }

    const byObjective = new Map<number, IObjectiveActivityNode>();
    nodes.forEach((n) => byObjective.set(n.id, n));
    for (const ao of activitiesObjectives) {
      const node = byObjective.get(ao.objectiveId);
      if (node) {
        (node.activities ||= []).push({
          id: ao.entityId,
          name: ao.entityName,
          type: ao.type,
        });
      }
    }

    return [...nodes.values()].filter((n) =>
      objectives.every((o) => o.id !== n.id || o.parentId === null),
    );
  }

  private checkIfOpNeedsDuplicatesCounter(user: User): boolean {
    if (user.roles.find(({ role }) => role === ERole.PLATFORM_ADMINISTRATOR)) {
      return true;
    }
    return false;
  }

  private getAllowedOpYears(): number[] {
    const { earliest, window } =
      this.appConfigService.generalSettingsConfig?.opYears;
    if (!earliest || !window) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_CONFIG_NOT_FOUND,
      );
    }

    const currentYear = dayjs().year();
    // Lower bound: the rolling look-back window, anchored at next year and
    // floored at `earliest` (unchanged behaviour).
    const start = Math.max(earliest, currentYear + 1 - (window - 1));
    // Upper bound: any year a template can be published for is creatable, so we
    // keep the creation ceiling in lockstep with the template publish horizon
    // (currentYear + 50). The published-template check
    // (NO_PUBLISHED_TEMPLATE_FOR_YEAR) remains the real gate on creation.
    const end = currentYear + PUBLISH_YEAR_HORIZON;
    const length = Math.max(0, end - start + 1);
    return Array.from({ length }, (_, i) => start + i);
  }

  /**
   * The years within the OP creation window that have a Published template —
   * the years for which OP creation can succeed (AOP-6612). Powers the FE's
   * proactive "Create" enable/disable (AC 2.3); the create-time 180 block stays
   * the hard guarantee.
   */
  async getCreatableYears(): Promise<number[]> {
    const allowedYears = this.getAllowedOpYears();
    const publishedYears = new Set(
      await this.opPlanTemplateRepository.findPublishedYears(),
    );
    return allowedYears.filter((year) => publishedYears.has(year));
  }

  async getAllowedOpYearsByEntityIdAndType(
    getAllowedYearsParamsDto: GetAllowedYearsParamsDto,
    getAllowedYearsDto: GetAllowedYearsQueryDto,
  ): Promise<number[]> {
    const { entityId } = getAllowedYearsParamsDto;
    const { entityType } = getAllowedYearsDto;
    const allowed = this.getAllowedOpYears();
    const existing = await this.operationPlanRepository.getOPYearsByEntity(
      entityId,
      entityType,
    );

    const taken = new Set((existing ?? []).map(Number));
    const selectable = allowed.filter((year) => !taken.has(year));

    if (await this.isPastYearRestrictedEntity(entityType, entityId)) {
      const currentYear = new Date().getFullYear();
      return selectable.filter((year) => year >= currentYear);
    }

    return selectable;
  }

  /**
   * AOP-6910 AC 10.a.vi / AOP-7082 AC 10.d — is this entity barred from owning
   * PAST-year OP plans? True for a **conversion successor in either direction**:
   * a Division created by upgrading a Department, or a Department created by
   * downgrading a Division. Those years belong to the archived predecessor's
   * history, and back-filling them on the successor would fabricate a plan the
   * predecessor never had. Manually-created divisions, departments, management
   * units and subsidiaries keep the full window — which is why each branch asks
   * the *reverse* association, not a column on the successor.
   *
   * Shared by the year picker (`getAllowedOpYearsByEntityIdAndType`) and the
   * create gate (`assertPastYearAllowedForEntity`) so the two cannot drift on
   * *which* entities are restricted. Extend this predicate, never either caller.
   */
  private async isPastYearRestrictedEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
  ): Promise<boolean> {
    if (entityType === EOperationPlanEntityType.DIVISION) {
      return this.divisionService.isConvertedFromDepartment(entityId);
    }
    if (entityType === EOperationPlanEntityType.DEPARTMENT) {
      return this.departmentService.isConvertedFromDivision(entityId);
    }
    return false;
  }

  /**
   * Server-side half of AC 10.a.vi. The picker hides past years for a converted
   * division; this refuses them, so a direct API call cannot back-fill a year
   * the UI never offered. Every other AOP-6910 render-time flag is paired with a
   * server guard — this keeps that property.
   */
  private async assertPastYearAllowedForEntity(
    entityType: EOperationPlanEntityType,
    entityId: number,
    year: number,
  ): Promise<void> {
    if (year >= new Date().getFullYear()) {
      return;
    }
    if (await this.isPastYearRestrictedEntity(entityType, entityId)) {
      throw new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_YEAR_NOT_ALLOWED,
      );
    }
  }

  /**
   * Count of OP Plans created from a template (`templateId`). Consumed by the
   * op-plan-template Unpublish freeze guard (AOP-6678) across the module
   * boundary — see the forwardRef wiring in both modules.
   */
  async countOpPlansByTemplateId(templateId: string): Promise<number> {
    return this.operationPlanRepository.countOpPlansByTemplateId(templateId);
  }

  /**
   * Count of legacy OP Plans (`legacyOpPlan: true`) for a planning year.
   * Consumed by the op-plan-template Unpublish freeze for seeded default
   * year-templates (AOP-6678 bugfix) across the module boundary.
   */
  async countLegacyOpPlansByYear(year: number): Promise<number> {
    return this.operationPlanRepository.countLegacyOpPlansByYear(year);
  }

  /**
   * The subset of the given template ids that have ≥1 OP Plan created from
   * them. Consumed by the op-plan-template list to flag `hasCreatedOpPlans`
   * (AOP-6678) across the module boundary — see the forwardRef wiring.
   */
  async getTemplateIdsWithOpPlans(templateIds: string[]): Promise<Set<string>> {
    return this.operationPlanRepository.getTemplateIdsWithOpPlans(templateIds);
  }

  /**
   * The set of op-type tier ids referenced by any OP plan — published/draft
   * main plans **and** per-user edit copies — scanned depth-independently
   * across the `sections` tree (AOP-1234). Consumed by the Tier module across
   * the module boundary for its usage guard/flags. `activeYearOnly` restricts
   * to current/future planning years (year >= current) for the Retire check.
   */
  async getOpTierIdsInUse(activeYearOnly = false): Promise<Set<number>> {
    const [mainIds, copyIds] = await Promise.all([
      this.operationPlanRepository.getOpTierIdsInUse(activeYearOnly),
      this.operationPlanCopyRepository.getOpTierIdsInUse(activeYearOnly),
    ]);
    for (const id of copyIds) {
      mainIds.add(id);
    }
    return mainIds;
  }
}
