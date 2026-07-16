import { Injectable } from '@nestjs/common';
import { toReadableDate } from '@common/helpers/date';
import {
  AuditLogDetailsDto,
  AuditLogListItemDto,
} from '@modules/audit-log/dto/audit-log.dto';
import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';
import { formatAffectedAreaLabelForExport } from '@modules/audit-log/helpers/audit-log-detail-projection.helper';
import {
  formatActorRoleDisplay,
  formatAuditActionLabel,
  humanizeEnum,
} from '@modules/audit-log/helpers/audit-log-search.helper';
import {
  AuditLogDetailChangesExportFields,
  AuditLogDetailExportFields,
  AUDIT_LOG_SNAPSHOT_FIELD_PRIORITY,
  AuditLogDetailPdfSectionTitle,
  AuditLogListExportColumns,
  AuditLogSnapshotTableColumns,
} from '@modules/audit-log/presenters/audit-log-export.presenter';
import {
  TDetailPdfRow,
  TDetailPdfSection,
} from '@modules/audit-log/presenters/audit-log-detail-pdf.types';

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
      [AuditLogListExportColumns.ACTION_TYPE]: formatAuditActionLabel(
        item.actionType,
      ),
      [AuditLogListExportColumns.DATE_AND_TIME]: toReadableDate(
        item.dateTime,
        tz ?? 'UTC',
      ),
      [AuditLogListExportColumns.AFFECTED_AREA]:
        formatAffectedAreaLabelForExport(item.affectedArea) || EMPTY_CELL,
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
      [AuditLogDetailExportFields.ACTION_TYPE]: formatAuditActionLabel(
        details.actionType,
      ),
      [AuditLogDetailExportFields.DATE_AND_TIME]: toReadableDate(
        details.dateTime,
        tz ?? 'UTC',
      ),
      [AuditLogDetailExportFields.AFFECTED_AREA]:
        formatAffectedAreaLabelForExport(details.affectedArea) || EMPTY_CELL,
      [AuditLogDetailExportFields.SUMMARY]: details.summary || EMPTY_CELL,
    };
  }

  toDetailPdfSections(
    dto: AuditLogDetailsDto,
    tz?: string,
  ): TDetailPdfSection[] {
    const sections: TDetailPdfSection[] = [];
    const details = dto.details ?? {};

    const coreRows = this.buildCoreDetailRows(dto, tz);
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

    return sections;
  }

  toChangeRow(
    change: IAuditLogChange,
  ): Record<AuditLogDetailChangesExportFields, string> {
    return {
      // The export keeps a single "Field" column: re-join the "Change Area"
      // and optional "Change Type" (templates) as `<Area> — <Type>` so the
      // PDF/XLSX layout is unchanged and never gains a blank column for the
      // producers that don't set a change type.
      [AuditLogDetailChangesExportFields.FIELD]: change.changeType
        ? `${change.field} — ${change.changeType}`
        : change.field,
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
    tz?: string,
  ): TDetailPdfRow[] {
    return [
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
        value: formatActorRoleDisplay({}, dto.actor.role) ?? EMPTY_CELL,
      },
      {
        label: AuditLogDetailExportFields.ACTION_TYPE,
        value: formatAuditActionLabel(dto.actionType),
      },
      {
        label: AuditLogDetailExportFields.DATE_AND_TIME,
        value: toReadableDate(dto.dateTime, tz ?? 'UTC'),
      },
      {
        label: AuditLogDetailExportFields.AFFECTED_AREA,
        value: formatAffectedAreaLabelForExport(dto.affectedArea) || EMPTY_CELL,
      },
      {
        label: AuditLogDetailExportFields.SUMMARY,
        value: dto.summary || EMPTY_CELL,
      },
    ];
  }

  private buildSnapshotSection(
    snapshot: unknown,
  ): TDetailPdfSection | undefined {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      return undefined;
    }

    const tableRows = this.sortSnapshotEntries(
      snapshot as Record<string, unknown>,
    ).map(([key, value]) => [
      this.humanizeFieldName(key),
      this.formatDetailValue(value),
    ]);

    if (!tableRows.length) {
      return undefined;
    }

    return {
      table: {
        headers: [
          AuditLogSnapshotTableColumns.FIELD,
          AuditLogSnapshotTableColumns.VALUE,
        ],
        rows: tableRows,
      },
    };
  }

  private sortSnapshotEntries(
    snapshot: Record<string, unknown>,
  ): [string, unknown][] {
    const entries = Object.entries(snapshot);
    const priorityIndex = (key: string): number => {
      const idx = AUDIT_LOG_SNAPSHOT_FIELD_PRIORITY.indexOf(
        key as (typeof AUDIT_LOG_SNAPSHOT_FIELD_PRIORITY)[number],
      );
      return idx === -1 ? AUDIT_LOG_SNAPSHOT_FIELD_PRIORITY.length : idx;
    };

    return entries.sort((a, b) => {
      const byPriority = priorityIndex(a[0]) - priorityIndex(b[0]);
      if (byPriority !== 0) {
        return byPriority;
      }
      return this.humanizeFieldName(a[0]).localeCompare(
        this.humanizeFieldName(b[0]),
      );
    });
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
    if (details.updatedSections !== undefined) {
      rows.push({
        label: 'Updated sections',
        value: this.formatDetailValue(details.updatedSections),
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
