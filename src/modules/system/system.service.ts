import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SystemSettingRepository } from '@modules/system/system-setting.repository';
import { SystemSetting } from '@common/database/models/system-setting.model';
import { EAllowedSystemSettingKeys } from '@modules/system/enums/allowed-system-settings-keys.enum';
import {
  OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT,
  OP_PLAN_ARCHIVE_RETENTION_YEARS_MIN,
} from '@common/constanst/constants';
import { SYSTEM_ERROR_VOCABULARY } from '@common/error-vocabularies/system.error.vocabulary';
import {
  ISystemSettingUpdatedPayload,
  SYSTEM_SETTING_UPDATED_EVENT,
} from '@modules/system/events/system.events';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { User } from '@common/database/models/user.model';

@Injectable()
export class SystemService {
  constructor(
    private readonly systemSettingRepository: SystemSettingRepository,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  async getSetting(
    key: EAllowedSystemSettingKeys,
  ): Promise<Partial<SystemSetting>> {
    const result = (await this.systemSettingRepository.getSetting(key)) ?? {
      key,
      value: null,
    };

    if (
      key === EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS &&
      result.value == null
    ) {
      return {
        ...result,
        value: String(OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT),
      };
    }

    return result;
  }

  async storeSetting(
    key: string,
    value: string,
    sessionUser?: User,
  ): Promise<void> {
    if (key === EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS) {
      this.assertValidOpPlanArchiveRetentionYears(value);
    }

    let archivingPreviousValue: string | null = null;
    if (key === EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS) {
      const previousResolved = await this.getSetting(
        EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
      );
      archivingPreviousValue = previousResolved.value ?? null;
    }

    await this.systemSettingRepository.storeSetting(key, value);

    const payload: ISystemSettingUpdatedPayload = { key, value };
    this.eventEmitter.emit(SYSTEM_SETTING_UPDATED_EVENT, payload);

    if (key === EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS) {
      const actorCtx = await this.auditActorContext.forUser(sessionUser);
      if (actorCtx) {
        this.auditLogService.logUpdate({
          entityType: EAuditEntity.ARCHIVING_SETTINGS,
          entityId: key,
          entityName: 'Archiving Period',
          actor: actorCtx.actor,
          ...(actorCtx.actorRoles?.length
            ? { actorRoles: actorCtx.actorRoles }
            : {}),
          metadata: {},
          changes: [
            {
              field: 'archivingPeriod',
              oldValue: archivingPreviousValue,
              newValue: value,
            },
          ],
          snapshot: {
            settingKey: key,
            previousValue: archivingPreviousValue,
            newValue: value,
          },
        });
      }
    }
  }

  private assertValidOpPlanArchiveRetentionYears(value: string): void {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new BadRequestException(
        SYSTEM_ERROR_VOCABULARY.OP_PLAN_ARCHIVE_RETENTION_INVALID,
      );
    }

    const years = parseInt(trimmed, 10);
    if (years < OP_PLAN_ARCHIVE_RETENTION_YEARS_MIN) {
      throw new BadRequestException(
        SYSTEM_ERROR_VOCABULARY.OP_PLAN_ARCHIVE_RETENTION_INVALID,
      );
    }
  }

  async getArchiveRetentionYears(): Promise<number> {
    const setting = await this.systemSettingRepository.getSetting(
      EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
    );

    const parsed = Number(setting?.value);
    if (
      !Number.isInteger(parsed) ||
      parsed < OP_PLAN_ARCHIVE_RETENTION_YEARS_MIN
    ) {
      return OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT;
    }

    return parsed;
  }
}
