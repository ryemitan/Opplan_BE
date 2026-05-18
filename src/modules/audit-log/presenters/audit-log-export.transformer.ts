import { Injectable } from '@nestjs/common';
import { toReadableDate } from '@common/helpers/date';
import {
  AuditLogDetailsDto,
  AuditLogListItemDto,
} from '@modules/audit-log/dto/audit-log.dto';
import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';
import { humanizeEnum } from '@modules/audit-log/helpers/audit-log-search.helper';
import {
  AuditLogDetailChangesExportFields,
  AuditLogDetailExportFields,
  AuditLogListExportColumns,
} from '@modules/audit-log/presenters/audit-log-export.presenter';

const EMPTY_CELL = '–';

@Injectable()
export class AuditLogExportTransformer {
  toListRow(
    item: AuditLogListItemDto,
    tz?: string,
  ): Record<AuditLogListExportColumns, string> {
    return {
      [AuditLogListExportColumns.ACTOR_NAME]: item.actor.fullName || EMPTY_CELL,
      [AuditLogListExportColumns.ACTOR_EMAIL]: item.actor.email ?? EMPTY_CELL,
      [AuditLogListExportColumns.ACTION_TYPE]: humanizeEnum(item.actionType),
      [AuditLogListExportColumns.DATE_AND_TIME]: toReadableDate(
        item.dateTime,
        tz ?? 'UTC',
      ),
      [AuditLogListExportColumns.AFFECTED_AREA]: humanizeEnum(
        item.affectedArea,
      ),
      [AuditLogListExportColumns.SUMMARY]: item.summary || EMPTY_CELL,
    };
  }

  toDetailFields(
    details: AuditLogDetailsDto,
    tz?: string,
  ): Record<AuditLogDetailExportFields, string> {
    return {
      [AuditLogDetailExportFields.ACTION_PERFORMED_BY]:
        details.actor.fullName || EMPTY_CELL,
      [AuditLogDetailExportFields.ACTOR_EMAIL]:
        details.actor.email ?? EMPTY_CELL,
      [AuditLogDetailExportFields.ACTOR_ROLE]: details.actor.role ?? EMPTY_CELL,
      [AuditLogDetailExportFields.ACTION_TYPE]: humanizeEnum(
        details.actionType,
      ),
      [AuditLogDetailExportFields.DATE_AND_TIME]: toReadableDate(
        details.dateTime,
        tz ?? 'UTC',
      ),
      [AuditLogDetailExportFields.AFFECTED_AREA]: humanizeEnum(
        details.affectedArea,
      ),
      [AuditLogDetailExportFields.SUMMARY]: details.summary || EMPTY_CELL,
    };
  }

  toChangeRow(
    change: IAuditLogChange,
  ): Record<AuditLogDetailChangesExportFields, string> {
    return {
      [AuditLogDetailChangesExportFields.FIELD]: change.field,
      [AuditLogDetailChangesExportFields.OLD_VALUE]: this.formatChangeValue(
        change.oldValue,
      ),
      [AuditLogDetailChangesExportFields.NEW_VALUE]: this.formatChangeValue(
        change.newValue,
      ),
    };
  }

  private formatChangeValue(value: unknown): string {
    if (value === null || value === undefined) {
      return EMPTY_CELL;
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  }
}
