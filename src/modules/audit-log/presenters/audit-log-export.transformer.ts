import { Injectable } from '@nestjs/common';
import { toReadableDate } from '@common/helpers/date';
import {
  AuditLogDetailsDto,
  AuditLogListItemDto,
} from '@modules/audit-log/dto/audit-log.dto';
import {
  IAuditLogChange,
  IAuditLogMetadata,
} from '@modules/audit-log/interfaces/seq.interface';
import { humanizeEnum } from '@modules/audit-log/helpers/audit-log-search.helper';
import {
  AuditLogDetailChangesExportFields,
  AuditLogDetailExportFields,
  AuditLogDetailPdfSectionTitle,
  AuditLogListExportColumns,
  AuditLogSnapshotTableColumns,
} from '@modules/audit-log/presenters/audit-log-export.presenter';
import {
  TDetailPdfRow,
  TDetailPdfSection,
} from '@modules/audit-log/presenters/audit-log-detail-pdf.types';

const EMPTY_CELL = '–';

const CORE_DETAIL_KEYS = new Set([
  'actionType',
  'actionPerformedBy',
  'changes',
  'snapshot',
  'entityType',
  'entityId',
  'entityName',
  'dateTime',
  'previousStatus',
  'newStatus',
  'feedback',
]);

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

  toDetailPdfSections(
    dto: AuditLogDetailsDto,
    tz?: string,
  ): TDetailPdfSection[] {
    const sections: TDetailPdfSection[] = [];
    const details = dto.details ?? {};

    const coreRows = this.buildCoreDetailRows(dto, details, tz);
    if (coreRows.length) {
      sections.push({ rows: coreRows });
    }

    const snapshotSection = this.buildSnapshotSection(details.snapshot);
    if (snapshotSection) {
      sections.push(snapshotSection);
    }

    const statusRows = this.buildStatusRows(details);
    if (statusRows.length) {
      sections.push({ rows: statusRows });
    }

    const changes = this.resolveChanges(dto, details);
    const changesSection = this.buildChangesSection(changes);
    if (changesSection) {
      sections.push(changesSection);
    }

    const metadataRows = this.buildMetadataRows(dto.metadata);
    if (metadataRows.length) {
      sections.push({
        title: AuditLogDetailPdfSectionTitle.METADATA,
        rows: metadataRows,
      });
    }

    const extraRows = this.buildExtraDetailRows(details);
    if (extraRows.length) {
      sections.push({
        title: AuditLogDetailPdfSectionTitle.ADDITIONAL_DETAILS,
        rows: extraRows,
      });
    }

    return sections;
  }

  toChangeRow(
    change: IAuditLogChange,
  ): Record<AuditLogDetailChangesExportFields, string> {
    return {
      [AuditLogDetailChangesExportFields.FIELD]: change.field,
      [AuditLogDetailChangesExportFields.OLD_VALUE]: this.formatDetailValue(
        change.oldValue,
      ),
      [AuditLogDetailChangesExportFields.NEW_VALUE]: this.formatDetailValue(
        change.newValue,
      ),
    };
  }

  private buildCoreDetailRows(
    dto: AuditLogDetailsDto,
    details: Record<string, unknown>,
    tz?: string,
  ): TDetailPdfRow[] {
    const rows: TDetailPdfRow[] = [
      {
        label: AuditLogDetailExportFields.ACTION_PERFORMED_BY,
        value: dto.actor.fullName || EMPTY_CELL,
      },
      {
        label: AuditLogDetailExportFields.ACTOR_EMAIL,
        value: dto.actor.email ?? EMPTY_CELL,
      },
      {
        label: AuditLogDetailExportFields.ACTOR_ROLE,
        value: dto.actor.role ?? EMPTY_CELL,
      },
      {
        label: AuditLogDetailExportFields.ACTION_TYPE,
        value: humanizeEnum(dto.actionType),
      },
      {
        label: AuditLogDetailExportFields.DATE_AND_TIME,
        value: toReadableDate(dto.dateTime, tz ?? 'UTC'),
      },
      {
        label: AuditLogDetailExportFields.AFFECTED_AREA,
        value: humanizeEnum(dto.affectedArea),
      },
      {
        label: AuditLogDetailExportFields.SUMMARY,
        value: dto.summary || EMPTY_CELL,
      },
    ];

    if (details.entityType !== undefined) {
      rows.push({
        label: 'Entity type',
        value: this.formatDetailValue(details.entityType, tz),
      });
    }
    if (details.entityId !== undefined) {
      rows.push({
        label: 'Entity id',
        value: this.formatDetailValue(details.entityId, tz),
      });
    }
    if (
      details.entityName !== undefined &&
      String(details.entityName) !== dto.summary
    ) {
      rows.push({
        label: 'Entity name',
        value: this.formatDetailValue(details.entityName, tz),
      });
    }

    return rows;
  }

  private buildSnapshotSection(
    snapshot: unknown,
  ): TDetailPdfSection | undefined {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      return undefined;
    }

    const tableRows = Object.entries(snapshot as Record<string, unknown>).map(
      ([key, value]) => [
        this.humanizeFieldName(key),
        this.formatDetailValue(value),
      ],
    );

    if (!tableRows.length) {
      return undefined;
    }

    return {
      title: AuditLogDetailPdfSectionTitle.SNAPSHOT,
      table: {
        headers: [
          AuditLogSnapshotTableColumns.FIELD,
          AuditLogSnapshotTableColumns.VALUE,
        ],
        rows: tableRows,
      },
    };
  }

  private buildStatusRows(details: Record<string, unknown>): TDetailPdfRow[] {
    const rows: TDetailPdfRow[] = [];

    if (details.previousStatus !== undefined) {
      rows.push({
        label: 'Previous status',
        value: this.formatDetailValue(details.previousStatus),
      });
    }
    if (details.newStatus !== undefined) {
      rows.push({
        label: 'New status',
        value: this.formatDetailValue(details.newStatus),
      });
    }
    if (details.feedback !== undefined) {
      rows.push({
        label: 'Feedback',
        value: this.formatDetailValue(details.feedback),
      });
    }

    return rows;
  }

  private resolveChanges(
    dto: AuditLogDetailsDto,
    details: Record<string, unknown>,
  ): IAuditLogChange[] {
    if (dto.changes?.length) {
      return dto.changes;
    }
    const fromDetails = details.changes;
    if (Array.isArray(fromDetails) && fromDetails.length) {
      return fromDetails as IAuditLogChange[];
    }
    return [];
  }

  private buildChangesSection(
    changes: IAuditLogChange[],
  ): TDetailPdfSection | undefined {
    if (!changes.length) {
      return undefined;
    }

    return {
      title: AuditLogDetailPdfSectionTitle.CHANGES,
      table: {
        headers: Object.values(AuditLogDetailChangesExportFields),
        rows: changes.map((change) =>
          Object.values(this.toChangeRow(change)).map(
            (cell) => cell?.toString() ?? '',
          ),
        ),
      },
    };
  }

  private buildMetadataRows(metadata?: IAuditLogMetadata): TDetailPdfRow[] {
    if (!metadata || typeof metadata !== 'object') {
      return [];
    }

    return Object.entries(metadata)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => ({
        label: this.humanizeFieldName(key),
        value: this.formatDetailValue(value),
      }));
  }

  private buildExtraDetailRows(
    details: Record<string, unknown>,
  ): TDetailPdfRow[] {
    return Object.entries(details)
      .filter(([key]) => !CORE_DETAIL_KEYS.has(key))
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => ({
        label: this.humanizeFieldName(key),
        value: this.formatDetailValue(value),
      }));
  }

  private humanizeFieldName(key: string): string {
    const snake = key.replace(/([A-Z])/g, '_$1').toLowerCase();
    return humanizeEnum(snake);
  }

  private formatDetailValue(value: unknown, tz?: string): string {
    if (value === null || value === undefined) {
      return EMPTY_CELL;
    }
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      if (!Number.isNaN(parsed) && /^\d{4}-\d{2}-\d{2}/.test(value)) {
        return toReadableDate(value, tz ?? 'UTC');
      }
      return value;
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  }
}
