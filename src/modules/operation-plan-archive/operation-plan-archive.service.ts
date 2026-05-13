import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { User } from '@common/database/models/user.model';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { SystemService } from '@modules/system/system.service';
import {
  ISystemSettingUpdatedPayload,
  SYSTEM_SETTING_UPDATED_EVENT,
} from '@modules/system/events/system.events';
import { EAllowedSystemSettingKeys } from '@modules/system/enums/allowed-system-settings-keys.enum';
import { EArchiveReason } from '@modules/operation-plan/enums/archive-reason.enum';
import { OP_PLAN_ARCHIVE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-archive.error.vocabulary';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

export interface IArchiveabilityCheck {
  ok: boolean;
  reason?: (typeof OP_PLAN_ARCHIVE_ERROR_VOCABULARY)[keyof typeof OP_PLAN_ARCHIVE_ERROR_VOCABULARY];
}

@Injectable()
export class OperationPlanArchiveService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly operationPlanCopyRepository: OperationPlanCopyRepository,
    @Inject(forwardRef(() => OperationPlanService))
    private readonly operationPlanService: OperationPlanService,
    private readonly systemService: SystemService,
    private readonly logger: AppLogger,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  private opPlanAuditMetadata(plan: OperationPlan) {
    const metadata: Record<string, unknown> = {
      opPlanId: plan?._id?.toString?.() ?? '',
    };
    switch (plan?.entityType) {
      case EOperationPlanEntityType.DIVISION:
        metadata.divisionId = plan.entityId;
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        metadata.departmentId = plan.entityId;
        break;
      case EOperationPlanEntityType.SUBSIDIARY:
        metadata.subsidiaryId = plan.entityId;
        break;
      default:
        break;
    }
    return metadata;
  }

  async isArchivable(
    plan: OperationPlan | null,
  ): Promise<IArchiveabilityCheck> {
    if (!plan) {
      return {
        ok: false,
        reason: OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_NOT_FOUND,
      };
    }

    if (plan.isArchived) {
      return {
        ok: false,
        reason: OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_ALREADY_ARCHIVED,
      };
    }

    const currentYear = new Date().getFullYear();
    if (plan.year >= currentYear) {
      return {
        ok: false,
        reason:
          OP_PLAN_ARCHIVE_ERROR_VOCABULARY.CANNOT_ARCHIVE_CURRENT_OR_FUTURE_YEAR,
      };
    }

    const unpublishedChangesCount =
      await this.operationPlanCopyRepository.countCopiesByMainOpId(
        plan._id.toString(),
      );
    if (unpublishedChangesCount > 0) {
      return {
        ok: false,
        reason: OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_HAS_UNPUBLISHED_CHANGES,
      };
    }

    return { ok: true };
  }

  async archiveManual(opId: string, user: User): Promise<OperationPlan> {
    const plan = (await this.operationPlanRepository.findOne(
      opId,
    )) as unknown as OperationPlan | null;

    const check = await this.isArchivable(plan);
    if (!check.ok) {
      if (check.reason === OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_NOT_FOUND) {
        throw new NotFoundException(check.reason);
      }
      if (
        check.reason ===
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_HAS_UNPUBLISHED_CHANGES
      ) {
        throw new ForbiddenException(check.reason);
      }
      throw new BadRequestException(check.reason);
    }

    const archived = await this.operationPlanRepository.markArchived(
      opId,
      EArchiveReason.MANUAL,
      user.id,
    );

    this.logger.log('OP_PLAN_ARCHIVED_MANUAL', {
      operationPlanId: opId,
      userId: user.id,
    });

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      const metaPlan = (archived ?? plan) as OperationPlan;
      this.auditLogService.logAction({
        entityType: EAuditEntity.OP_PLAN,
        entityId: opId,
        entityName: archived?.title ?? plan?.title ?? opId,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.opPlanAuditMetadata(archived ?? plan),
        actionType: EAuditAction.ARCHIVE,
        snapshot: {
          opPlanTitle: metaPlan?.title,
          year: metaPlan?.year,
          status: metaPlan?.status,
          entityType: metaPlan?.entityType,
          entityId: metaPlan?.entityId,
        },
        extra: {
          archiveReason: EArchiveReason.MANUAL,
        },
      });
    }

    return archived;
  }

  async unarchiveManual(opId: string, user: User): Promise<OperationPlan> {
    const plan = (await this.operationPlanRepository.findOne(
      opId,
    )) as unknown as OperationPlan | null;

    if (!plan) {
      throw new NotFoundException(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_NOT_FOUND,
      );
    }

    if (!plan.isArchived) {
      throw new BadRequestException(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_NOT_ARCHIVED,
      );
    }

    const exemptWillApply = plan.archiveReason === EArchiveReason.AUTO;

    const unarchived = await this.operationPlanRepository.markUnarchived(opId);

    if (!unarchived) {
      throw new NotFoundException(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_NOT_FOUND,
      );
    }

    this.logger.log('OP_PLAN_UNARCHIVED_MANUAL', {
      operationPlanId: opId,
      userId: user.id,
      exemptFromAutoArchiveApplied: exemptWillApply,
    });

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      const unarchivedPlan = unarchived as unknown as OperationPlan;
      this.auditLogService.logAction({
        entityType: EAuditEntity.OP_PLAN,
        entityId: opId,
        entityName: unarchivedPlan?.title ?? plan.title ?? opId,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.opPlanAuditMetadata(unarchivedPlan ?? plan),
        actionType: EAuditAction.UNARCHIVE,
        snapshot: {
          opPlanTitle: unarchivedPlan?.title ?? plan.title,
          year: unarchivedPlan?.year ?? plan.year,
          status: unarchivedPlan?.status ?? plan.status,
          entityType: unarchivedPlan?.entityType ?? plan.entityType,
          entityId: unarchivedPlan?.entityId ?? plan.entityId,
        },
        extra: {
          exemptFromAutoArchiveApplied: exemptWillApply,
        },
      });
    }

    return unarchived as unknown as OperationPlan;
  }

  async archiveAutomatic(): Promise<{ archivedCount: number }> {
    const retentionYears = await this.systemService.getArchiveRetentionYears();
    const currentYear = new Date().getFullYear();
    const thresholdYear = currentYear - retentionYears;

    const eligiblePlans =
      await this.operationPlanRepository.findPlansEligibleForAutoArchive(
        thresholdYear,
      );

    if (!eligiblePlans.length) {
      this.logger.log('OP_PLAN_AUTO_ARCHIVE_NO_ELIGIBLE', {
        thresholdYear,
        retentionYears,
      });
      return { archivedCount: 0 };
    }

    let archivedCount = 0;
    for (const plan of eligiblePlans) {
      try {
        const planId = plan._id.toString();

        await this.operationPlanService.discardAllCopiesForOp(planId);

        await this.operationPlanRepository.markArchived(
          planId,
          EArchiveReason.AUTO,
          null,
        );

        archivedCount += 1;
      } catch (err) {
        this.logger.error('OP_PLAN_AUTO_ARCHIVE_FAILED', {
          operationPlanId: plan._id?.toString(),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    this.logger.log('OP_PLAN_AUTO_ARCHIVE_COMPLETED', {
      thresholdYear,
      retentionYears,
      archivedCount,
      eligibleCount: eligiblePlans.length,
    });

    return { archivedCount };
  }

  @OnEvent(SYSTEM_SETTING_UPDATED_EVENT)
  async onSystemSettingUpdated(
    payload: ISystemSettingUpdatedPayload,
  ): Promise<void> {
    if (
      payload?.key !== EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS
    ) {
      return;
    }

    try {
      await this.archiveAutomatic();
    } catch (err) {
      this.logger.error('OP_PLAN_AUTO_ARCHIVE_ON_SETTING_UPDATE_FAILED', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
