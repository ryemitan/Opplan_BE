import {
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Response } from 'express';
import * as ExcelJS from 'exceljs';
import { stringify } from 'csv-stringify';
import PDFDocument from 'pdfkit-table';
import { getIsoDate30DaysAgo } from '@common/helpers/date';
import { AUDIT_LOG_ERROR_VOCABULARY } from '@common/error-vocabularies/audit-log.error.vocabulary';
import { AuditLogExportTransformer } from '@modules/audit-log/presenters/audit-log-export.transformer';
import { AuditLogListExportColumns } from '@modules/audit-log/presenters/audit-log-export.presenter';
import { TDetailPdfSection } from '@modules/audit-log/presenters/audit-log-detail-pdf.types';
import { formatAuditActionLabel } from '@modules/audit-log/helpers/audit-log-search.helper';
import { MAX_AUDIT_LOG_PDF_ROWS } from '@modules/audit-log/audit-log-export.constants';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { UserService } from '@modules/user/user.service';
import { DepartmentService } from '@modules/department/department.service';
import { User } from '@common/database/models/user.model';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ELogType } from '@common/enums/log-type.enum';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import {
  AuditLogActorDto,
  AuditLogDetailsDto,
  AuditLogListItemDto,
} from '@modules/audit-log/dto/audit-log.dto';
import { GetAuditLogsDto } from '@modules/audit-log/dto/get-audit-logs.dto';
import {
  formatAffectedAreaLabelForExport,
  projectAuditLogChangesForResponse,
  projectAuditLogDetails,
  resolveAuditAffectedArea,
} from '@modules/audit-log/helpers/audit-log-detail-projection.helper';
import {
  appendSearchAndDateFilters,
  applyAuditLogSearchIndexToProps,
  AuditLogSeqFilterOptions,
  escapeSeqLiteral,
  formatActorRoleDisplay,
} from '@modules/audit-log/helpers/audit-log-search.helper';
import {
  IAuditLogActionPayload,
  IAuditLogBasePayload,
  IAuditLogChange,
  IAuditLogMetadata,
  IAuditLogUpdatePayload,
  ISeqAuditLogProperties,
  SeqEvent,
  SeqProperty,
} from '@modules/audit-log/interfaces/seq.interface';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { isEqual } from 'lodash';

interface AuditLogScope {
  hasFullAccess: boolean;
  isCrrAdmin: boolean;
  isOnlyCrrAdmin: boolean;
  isDivisionAdmin: boolean;
  isDepartmentAdmin: boolean;
  isSubsidiaryAdmin: boolean;
  divisionIds: number[];
  departmentIds: number[];
  subsidiaryIds: number[];
  childDepartmentIds: number[];
}

@Injectable()
export class AuditLogService {
  constructor(
    private readonly logger: AppLogger,
    private readonly config: AppConfigService,
    @Inject(forwardRef(() => UserService))
    private readonly userService: UserService,
    @Inject(forwardRef(() => DepartmentService))
    private readonly departmentService: DepartmentService,
    private readonly exportTransformer: AuditLogExportTransformer,
  ) {}

  // ---------------------------------------------------------------------------
  // Public write helpers
  // ---------------------------------------------------------------------------

  /**
   * Emit a CREATE audit event. Domain services call this immediately after a
   * successful insert.
   */
  logCreate(payload: IAuditLogBasePayload): void {
    this.emit(EAuditAction.CREATE, payload);
  }

  /**
   * Emit an UPDATE audit event with a `changes[]` diff.
   */
  logUpdate(payload: IAuditLogUpdatePayload): void {
    const { changes, extra, ...base } = payload;
    this.emit(EAuditAction.UPDATE, base, { changes, ...extra });
  }

  /**
   * Emit a DELETE audit event.
   */
  logDelete(payload: IAuditLogBasePayload): void {
    this.emit(EAuditAction.DELETE, payload);
  }

  /**
   * Emit a non-CRUD action (login/logout, OP plan workflow transitions,
   * archive/unarchive, file upload/download, CRR ops, etc.).
   */
  logAction(payload: IAuditLogActionPayload): void {
    this.emit(payload.actionType, payload, payload.extra);
  }

  /**
   * Diff two snapshots on a whitelist of fields. Returns only entries where
   * the value differs. Used by writers to build UPDATE `changes[]`.
   */
  diffChanges<T extends Record<string, unknown>>(
    before: T | null | undefined,
    after: T | null | undefined,
    fields: (keyof T)[],
  ): IAuditLogChange[] {
    if (!before || !after) {
      return [];
    }

    const changes: IAuditLogChange[] = [];
    for (const field of fields) {
      const oldValue = before[field];
      const newValue = after[field];
      if (oldValue === undefined && newValue === undefined) {
        continue;
      }
      if (!isEqual(oldValue, newValue)) {
        changes.push({
          field: String(field),
          oldValue: oldValue ?? null,
          newValue: newValue ?? null,
        });
      }
    }
    return changes;
  }

  // ---------------------------------------------------------------------------
  // Public read API
  // ---------------------------------------------------------------------------

  async getAuditLogs(
    query: GetAuditLogsDto,
    user: User,
  ): Promise<PaginationOutputEntity<AuditLogListItemDto>> {
    try {
      const page = Math.max(1, query.page ?? 1);
      const limit = Math.max(1, query.limit ?? 10);

      const scope = await this.buildScope(user);
      const seqQuery = this.buildSeqQuery(scope, {
        search: query.search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        actionTypes: query.actionTypes,
        affectedAreas: query.affectedAreas,
      });

      const seqEvents = await this.fetchSeqEventsForPage(seqQuery, page, limit);
      const rows = this.mapSeqEventsToAuditLogs(seqEvents);
      await this.attachActorInfo(rows);

      const count = await this.getAuditLogsCount(seqQuery);

      return { rows, count };
    } catch (error) {
      this.logger.error('Failed to fetch audit logs from Seq', {
        message: error?.message,
        stack: error?.stack,
      });
      throw new InternalServerErrorException('Failed to fetch audit logs');
    }
  }

  async getAuditLogDetails(
    id: string,
    user: User,
  ): Promise<AuditLogDetailsDto> {
    let event: SeqEvent;

    try {
      const url = `${this.config.seqApiUrl}/api/events/${encodeURIComponent(id)}`;
      const response = await fetch(url, { headers: this.getSeqHeaders() });

      if (!response.ok) {
        if (response.status === 404) {
          throw new NotFoundException(
            AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_NOT_FOUND,
          );
        }
        throw new Error(`Seq API error: ${response.statusText}`);
      }

      event = (await response.json()) as SeqEvent;

      if (!event?.Id) {
        throw new NotFoundException(
          AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_NOT_FOUND,
        );
      }
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Failed to fetch audit log details from Seq', {
        message: error?.message,
        stack: error?.stack,
        eventId: id,
      });
      throw new InternalServerErrorException(
        'Failed to fetch audit log details',
      );
    }

    const props = this.convertPropertiesToObject(event.Properties ?? []);

    if (!this.isOwnAuditEvent(props)) {
      throw new NotFoundException(
        AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_NOT_FOUND,
      );
    }
    const scope = await this.buildScope(user);

    if (!this.canUserAccessLog(scope, props)) {
      throw new ForbiddenException('Access denied to this audit log');
    }

    const baseItem = this.mapSeqEventToListItem(event, props);
    await this.attachActorInfo([baseItem]);
    await this.enrichActorDesignation(baseItem.actor);

    const details = this.buildDetails(props, baseItem.actor);
    const changes = projectAuditLogChangesForResponse(props);

    return {
      ...baseItem,
      details,
      changes,
      metadata: props.metadata,
    };
  }

  // ---------------------------------------------------------------------------
  // Seq filter (used by getAuditLogs)
  // ---------------------------------------------------------------------------

  /**
   * Builds the Seq `filter` query for the list endpoint. Exposed (non-private)
   * to enable unit testing.
   */
  buildSeqQuery(
    scope: AuditLogScope,
    options?: AuditLogSeqFilterOptions,
  ): string {
    const conditions: string[] = [
      `auditLogType = '${ELogType.AUDIT_LOG}'`,
      ...this.getOwnServiceConditions(),
    ];

    // CRR carve-out: Platform Admin who is NOT CRR Admin should not see CRR logs.
    if (scope.hasFullAccess && !scope.isCrrAdmin) {
      conditions.push(`@Properties.entityType <> '${EAuditEntity.CRR}'`);
    }

    // CRR-Admin-only: scope to CRR logs.
    if (scope.isOnlyCrrAdmin) {
      conditions.push(`@Properties.entityType = '${EAuditEntity.CRR}'`);
    } else if (!scope.hasFullAccess) {
      const orClauses = this.getUserScopeConditions(scope);
      if (orClauses.length > 0) {
        conditions.push(`(${orClauses.join(' OR ')})`);
      }
    }

    appendSearchAndDateFilters(conditions, options);

    return conditions.join(' AND ');
  }

  /**
   * Builds the OR clauses that constrain audit log visibility for a non-Platform
   * admin user (Division Admin / Department Admin / Subsidiary Admin / CRR Admin
   * in addition to other roles).
   */
  getUserScopeConditions(scope: AuditLogScope): string[] {
    const clauses: string[] = [];

    if (scope.isCrrAdmin) {
      clauses.push(`@Properties.entityType = '${EAuditEntity.CRR}'`);
    }

    if (scope.isDivisionAdmin) {
      for (const id of scope.divisionIds) {
        clauses.push(`@Properties.metadata.divisionId = ${id}`);
        // AOP-6760 — upgrade log's former-parent division visibility.
        clauses.push(`@Properties.metadata.relatedDivisionId = ${id}`);
      }
      for (const id of scope.childDepartmentIds) {
        clauses.push(`@Properties.metadata.departmentId = ${id}`);
      }
    }

    if (scope.isDepartmentAdmin) {
      for (const id of scope.departmentIds) {
        clauses.push(`@Properties.metadata.departmentId = ${id}`);
      }
    }

    if (scope.isSubsidiaryAdmin) {
      for (const id of scope.subsidiaryIds) {
        clauses.push(`@Properties.metadata.subsidiaryId = ${id}`);
      }
    }

    // Admins can always see their own actions
    if (
      scope.isDivisionAdmin ||
      scope.isDepartmentAdmin ||
      scope.isSubsidiaryAdmin
    ) {
      // Note: actor id is appended in the calling code that knows user.id.
      // We keep the clause shape consistent.
    }

    return clauses;
  }

  /**
   * In-memory mirror of `getUserScopeConditions` used by the details endpoint
   * to recheck access after fetching one event.
   */
  canUserAccessLog(
    scope: AuditLogScope,
    props: ISeqAuditLogProperties,
  ): boolean {
    if (scope.isOnlyCrrAdmin) {
      return props.entityType === EAuditEntity.CRR;
    }

    if (scope.hasFullAccess) {
      if (!scope.isCrrAdmin && props.entityType === EAuditEntity.CRR) {
        return false;
      }
      return true;
    }

    if (scope.isCrrAdmin && props.entityType === EAuditEntity.CRR) {
      return true;
    }

    const metadata = props.metadata;
    if (!metadata) {
      return false;
    }

    if (scope.isDivisionAdmin) {
      if (
        typeof metadata.divisionId === 'number' &&
        scope.divisionIds.includes(metadata.divisionId)
      ) {
        return true;
      }
      // AOP-6760 — upgrade log's former-parent division visibility.
      if (
        typeof metadata.relatedDivisionId === 'number' &&
        scope.divisionIds.includes(metadata.relatedDivisionId)
      ) {
        return true;
      }
      if (
        typeof metadata.departmentId === 'number' &&
        scope.childDepartmentIds.includes(metadata.departmentId)
      ) {
        return true;
      }
    }

    if (scope.isDepartmentAdmin) {
      if (
        typeof metadata.departmentId === 'number' &&
        scope.departmentIds.includes(metadata.departmentId)
      ) {
        return true;
      }
    }

    if (scope.isSubsidiaryAdmin) {
      if (
        typeof metadata.subsidiaryId === 'number' &&
        scope.subsidiaryIds.includes(metadata.subsidiaryId)
      ) {
        return true;
      }
    }

    return false;
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  resolveExportFilters(query: GetAuditLogsDto): AuditLogSeqFilterOptions {
    const filters: AuditLogSeqFilterOptions = {
      search: query.search,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      actionTypes: query.actionTypes,
      affectedAreas: query.affectedAreas,
    };

    if (!filters.dateFrom) {
      filters.dateFrom = getIsoDate30DaysAgo();
    }

    return filters;
  }

  async buildExportSeqQuery(
    query: GetAuditLogsDto,
    user: User,
  ): Promise<string> {
    const scope = await this.buildScope(user);
    const filters = this.resolveExportFilters(query);
    return this.buildSeqQuery(scope, filters);
  }

  /**
   * Preflight for list exports: builds Seq filter and ensures at least one row.
   * Call before setting download headers so errors return JSON (not 500).
   */
  async validateListExport(
    query: GetAuditLogsDto,
    user: User,
  ): Promise<string> {
    const seqQuery = await this.buildExportSeqQuery(query, user);
    await this.ensureExportHasData(seqQuery);
    return seqQuery;
  }

  async fetchSeqEventsForPages(
    seqQuery: string,
    pageSize: number,
    onPage: (events: SeqEvent[]) => Promise<void>,
  ): Promise<void> {
    let afterId: string | undefined;
    let hasMore = true;

    while (hasMore) {
      const url = new URL(`${this.config.seqApiUrl}/api/events/signal`);
      url.searchParams.set('count', String(pageSize));
      url.searchParams.set('filter', seqQuery);
      if (afterId) {
        url.searchParams.set('afterId', afterId);
      }

      const response = await fetch(url.toString(), {
        headers: this.getSeqHeaders(),
      });

      if (!response.ok) {
        const body = await response.text();
        this.logger.error('Seq API error during audit log export', {
          status: response.status,
          statusText: response.statusText,
          body,
          seqQuery,
        });
        throw new InternalServerErrorException(
          AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_EXPORT_FAILED,
        );
      }

      const data = (await response.json()) as { Events?: SeqEvent[] };
      const events: SeqEvent[] = data.Events ?? [];

      await onPage(events);

      hasMore = events.length === pageSize;
      afterId = events[events.length - 1]?.Id;
    }
  }

  async generateAuditLogXlsx(
    seqQuery: string,
    timeZone: string | undefined,
    res: Response,
  ): Promise<void> {
    try {
      const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
        stream: res,
        useSharedStrings: true,
        useStyles: false,
      });

      const worksheet = workbook.addWorksheet('Audit logs');
      worksheet.addRow(Object.values(AuditLogListExportColumns)).commit();

      await this.fetchSeqEventsForPages(seqQuery, 200, async (events) => {
        const rows = this.mapSeqEventsToAuditLogs(events);
        await this.attachActorInfo(rows);

        for (const row of rows) {
          const presented = this.exportTransformer.toListRow(row, timeZone);
          worksheet.addRow(Object.values(presented)).commit();
        }
      });

      await workbook.commit();
    } catch (error) {
      this.rethrowExportError(error);
    }
  }

  async generateAuditLogCsv(
    seqQuery: string,
    timeZone: string | undefined,
    res: Response,
  ): Promise<void> {
    try {
      const columns = Object.values(AuditLogListExportColumns);
      const stringifier = stringify({
        header: true,
        columns,
      });

      stringifier.pipe(res);

      await this.fetchSeqEventsForPages(seqQuery, 200, async (events) => {
        const rows = this.mapSeqEventsToAuditLogs(events);
        await this.attachActorInfo(rows);

        for (const row of rows) {
          const presented = this.exportTransformer.toListRow(row, timeZone);
          stringifier.write(Object.values(presented));
        }
      });

      stringifier.end();
    } catch (error) {
      this.rethrowExportError(error);
    }
  }

  async generateAuditLogPdf(
    query: GetAuditLogsDto,
    user: User,
    timeZone: string | undefined,
  ): Promise<PDFDocument> {
    try {
      const seqQuery = await this.buildExportSeqQuery(query, user);
      const count = await this.ensureExportHasData(seqQuery);
      this.ensurePdfExportWithinLimit(count);

      const tableRows: string[][] = [];

      await this.fetchSeqEventsForPages(seqQuery, 200, async (events) => {
        const rows = this.mapSeqEventsToAuditLogs(events);
        await this.attachActorInfo(rows);

        for (const row of rows) {
          const presented = this.exportTransformer.toListRow(row, timeZone);
          tableRows.push(
            Object.values(presented).map((cell) => cell?.toString() ?? ''),
          );
        }
      });

      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 40,
      });

      doc.font('Helvetica').fontSize(20).text('Audit Logs\n\n');
      doc.font('Helvetica').fontSize(10);

      await doc.table(
        {
          headers: Object.values(AuditLogListExportColumns),
          rows: tableRows,
        },
        {
          prepareHeader: () => doc.font('Helvetica-Bold'),
          prepareRow: () => doc.font('Helvetica').fontSize(10),
        },
      );

      return doc;
    } catch (error) {
      this.rethrowExportError(error);
    }
  }

  async generateAuditLogDetailPdf(
    id: string,
    user: User,
    timeZone: string | undefined,
  ): Promise<PDFDocument> {
    try {
      const auditLogDetails = await this.getAuditLogDetails(id, user);

      const doc = new PDFDocument({
        size: 'A4',
        layout: 'portrait',
        margin: 40,
      });

      doc
        .font('Helvetica')
        .fontSize(15)
        .text(
          `${formatAuditActionLabel(auditLogDetails.actionType)} ${formatAffectedAreaLabelForExport(auditLogDetails.affectedArea)}\n\n`,
        );

      doc.font('Helvetica').fontSize(10);

      const sections = this.exportTransformer.toDetailPdfSections(
        auditLogDetails,
        timeZone,
      );
      await this.renderDetailPdfSections(doc, sections);

      return doc;
    } catch (error) {
      this.rethrowExportError(error);
    }
  }

  private async renderDetailPdfSections(
    doc: PDFDocument,
    sections: TDetailPdfSection[],
  ): Promise<void> {
    for (const section of sections) {
      if (section.title) {
        doc.font('Helvetica-Bold').fontSize(11).text(`${section.title}\n`);
        doc.font('Helvetica').fontSize(10);
      }

      if (section.rows?.length) {
        for (const { label, value } of section.rows) {
          const y = doc.y;
          doc.text(label);
          doc.x = 180;
          doc.y = y;
          doc.text(value);
          doc.x = 40;
        }
        doc.text('\n');
      }

      if (section.table?.rows.length) {
        await doc.table(
          {
            headers: section.table.headers,
            rows: section.table.rows,
          },
          {
            width: 500,
            prepareHeader: () => doc.font('Helvetica-Bold'),
            prepareRow: () => doc.font('Helvetica').fontSize(10),
          },
        );
        doc.text('\n');
      }
    }
  }

  private async ensureExportHasData(seqQuery: string): Promise<number> {
    const count = await this.getAuditLogsCount(seqQuery);
    if (count === 0) {
      throw new NotFoundException(
        AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_EXPORT_NO_DATA,
      );
    }
    return count;
  }

  private ensurePdfExportWithinLimit(count: number): void {
    if (count > MAX_AUDIT_LOG_PDF_ROWS) {
      throw new PayloadTooLargeException(
        AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_EXPORT_PDF_TOO_LARGE,
      );
    }
  }

  private rethrowExportError(error: unknown): never {
    if (
      error instanceof NotFoundException ||
      error instanceof ForbiddenException ||
      error instanceof PayloadTooLargeException
    ) {
      throw error;
    }

    if (error instanceof InternalServerErrorException) {
      throw error;
    }

    this.logger.error('Audit log export failed', {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    throw new InternalServerErrorException(
      AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_EXPORT_GENERATION_FAILED,
    );
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private emit(
    actionType: EAuditAction,
    payload: IAuditLogBasePayload,
    extra: Record<string, unknown> = {},
  ): void {
    const actorFullName = this.formatActorName(payload.actor);

    const props: ISeqAuditLogProperties & { auditLogType: ELogType } = {
      auditLogType: ELogType.AUDIT_LOG,
      actionType,
      entityType: payload.entityType,
      entityId: payload.entityId,
      entityName: payload.entityName,
      actorId: payload.actor.id,
      actorFullName,
      actorEmail: payload.actor.email,
      actorRoles: payload.actorRoles,
      metadata: payload.metadata,
      snapshot: payload.snapshot,
      timestamp: new Date().toISOString(),
      ...extra,
    };

    applyAuditLogSearchIndexToProps(props, extra);

    const message = `Audit: User ${payload.actor.id} ${actionType} ${payload.entityType} ${payload.entityName}`;
    this.logger.log(message, props);
  }

  private formatActorName(actor: IAuditLogBasePayload['actor']): string {
    if (!actor) {
      return '';
    }
    const first = actor.firstName ?? '';
    const last = actor.lastName ?? '';
    return `${first} ${last}`.trim();
  }

  /**
   * Build the caller's audit-log scope from their UserRole + RoleAssignment
   * graph. Exposed for unit tests but treat as internal.
   */
  async buildScope(user: User): Promise<AuditLogScope> {
    const roleNames = (user.roles ?? []).map((r) => r.role);

    const hasFullAccess = roleNames.includes(ERole.PLATFORM_ADMINISTRATOR);
    const isCrrAdmin = roleNames.includes(ERole.CRR_ADMINISTRATOR);
    const isDivisionAdmin = roleNames.includes(ERole.DIVISION_ADMINISTRATOR);
    const isDepartmentAdmin = roleNames.includes(
      ERole.DEPARTMENT_ADMINISTRATOR,
    );
    const isSubsidiaryAdmin = roleNames.includes(
      ERole.SUBSIDIARY_ADMINISTRATOR,
    );

    const divisionIds: number[] = [];
    const departmentIds: number[] = [];
    const subsidiaryIds: number[] = [];

    for (const userRole of user.roles ?? []) {
      const isAuditEligible =
        userRole.role === ERole.DIVISION_ADMINISTRATOR ||
        userRole.role === ERole.DEPARTMENT_ADMINISTRATOR ||
        userRole.role === ERole.SUBSIDIARY_ADMINISTRATOR;

      if (!isAuditEligible) {
        continue;
      }

      for (const assignment of userRole.roleAssignments ?? []) {
        switch (assignment.entityType) {
          case EUserAssignment.DIVISION:
            if (userRole.role === ERole.DIVISION_ADMINISTRATOR) {
              divisionIds.push(assignment.entityId);
            }
            break;
          case EUserAssignment.DEPARTMENT:
            if (userRole.role === ERole.DEPARTMENT_ADMINISTRATOR) {
              departmentIds.push(assignment.entityId);
            }
            break;
          case EUserAssignment.SUBSIDIARY:
            if (userRole.role === ERole.SUBSIDIARY_ADMINISTRATOR) {
              subsidiaryIds.push(assignment.entityId);
            }
            break;
          default:
            break;
        }
      }
    }

    let childDepartmentIds: number[] = [];
    if (isDivisionAdmin && divisionIds.length > 0) {
      childDepartmentIds =
        await this.departmentService.getDepartmentIdsByDivisionIdsArr(
          divisionIds,
        );
    }

    const isOnlyCrrAdmin =
      isCrrAdmin &&
      !hasFullAccess &&
      !isDivisionAdmin &&
      !isDepartmentAdmin &&
      !isSubsidiaryAdmin;

    return {
      hasFullAccess,
      isCrrAdmin,
      isOnlyCrrAdmin,
      isDivisionAdmin,
      isDepartmentAdmin,
      isSubsidiaryAdmin,
      divisionIds: Array.from(new Set(divisionIds)),
      departmentIds: Array.from(new Set(departmentIds)),
      subsidiaryIds: Array.from(new Set(subsidiaryIds)),
      childDepartmentIds: Array.from(new Set(childDepartmentIds)),
    };
  }

  private async fetchSeqEventsForPage(
    seqQuery: string,
    page: number,
    limit: number,
  ): Promise<SeqEvent[]> {
    let currentPage = 1;
    let afterId: string | undefined;
    let events: SeqEvent[] = [];

    while (currentPage <= page) {
      const url = new URL(`${this.config.seqApiUrl}/api/events/signal`);
      url.searchParams.set('count', String(limit));
      url.searchParams.set('filter', seqQuery);
      if (afterId) {
        url.searchParams.set('afterId', afterId);
      }

      const response = await fetch(url.toString(), {
        headers: this.getSeqHeaders(),
      });

      if (!response.ok) {
        const body = await response.text();
        this.logger.error('Seq API error details', {
          status: response.status,
          statusText: response.statusText,
          body,
          seqQuery,
        });
        throw new Error(`Seq API error: ${response.statusText}`);
      }

      const data = (await response.json()) as { Events?: SeqEvent[] };
      const pageEvents: SeqEvent[] = data.Events ?? [];

      if (currentPage === page) {
        events = pageEvents;
        break;
      }

      if (!pageEvents.length) {
        return [];
      }

      afterId = pageEvents[pageEvents.length - 1].Id;
      currentPage += 1;
    }

    return events;
  }

  private async getAuditLogsCount(filter: string): Promise<number> {
    try {
      const url = new URL(`${this.config.seqApiUrl}/api/data`);
      url.searchParams.set(
        'q',
        `select count(*) as c from stream where ${filter}`,
      );

      const response = await fetch(url.toString(), {
        headers: this.getSeqHeaders(),
      });

      if (!response.ok) {
        this.logger.warn(`Failed to get audit logs count: ${response.status}`);
        return 0;
      }

      const data = (await response.json()) as { Rows?: unknown };
      return this.parseSeqCountResult(data.Rows);
    } catch (error) {
      this.logger.error('Failed to get audit logs count from Seq', {
        message: error?.message,
        filter,
      });
      return 0;
    }
  }

  private mapSeqEventsToAuditLogs(events: SeqEvent[]): AuditLogListItemDto[] {
    return events.map((event) => {
      const props = this.convertPropertiesToObject(event.Properties ?? []);
      return this.mapSeqEventToListItem(event, props);
    });
  }

  private mapSeqEventToListItem(
    event: SeqEvent,
    props: ISeqAuditLogProperties,
  ): AuditLogListItemDto {
    return {
      id: event.Id,
      actor: {
        id: Number(props.actorId ?? 0),
        fullName: props.actorFullName ?? '',
        email: props.actorEmail,
        role: formatActorRoleDisplay(props),
      },
      actionType: props.actionType ?? EAuditAction.CREATE,
      dateTime: event.Timestamp,
      affectedArea: resolveAuditAffectedArea(props),
      summary: props.entityName ?? '',
    };
  }

  /**
   * For each row whose actor row is empty (e.g. older events that didn't ship
   * actorFullName), batch-resolve the user from Postgres so the table can show
   * the current full name.
   */
  private async enrichActorDesignation(actor: AuditLogActorDto): Promise<void> {
    if (!actor.id || actor.id <= 0) {
      return;
    }
    const users = await this.userService.getUserWithNestedAssignments(actor.id);
    const user = users?.[0] as { designation?: string } | undefined;
    if (user?.designation) {
      actor.designation = user.designation;
    }
  }

  private async attachActorInfo(rows: AuditLogListItemDto[]): Promise<void> {
    const missingIds = Array.from(
      new Set(
        rows
          .filter((row) => row.actor.id > 0 && !row.actor.fullName)
          .map((row) => row.actor.id),
      ),
    );

    if (!missingIds.length) {
      return;
    }

    const users = await this.userService.findAllByIds(missingIds);
    const byId = new Map<number, User>(users.map((u) => [u.id, u]));

    for (const row of rows) {
      if (row.actor.fullName) {
        continue;
      }
      const user = byId.get(row.actor.id);
      if (user) {
        row.actor.fullName = `${user.firstName} ${user.lastName}`.trim();
        row.actor.email = row.actor.email ?? user.email;
      }
    }
  }

  /**
   * Builds the PDF-aligned `details` payload for the details endpoint.
   */
  private buildDetails(
    props: ISeqAuditLogProperties,
    actor: AuditLogActorDto,
  ): Record<string, unknown> {
    return projectAuditLogDetails({ props, actor });
  }

  /**
   * Seq is shared with other applications and environments that may emit
   * events of the same shape, so every read is pinned to this service + env.
   */
  private getOwnServiceConditions(): string[] {
    const serviceName = escapeSeqLiteral(this.config.seqServiceName ?? '');
    const env = escapeSeqLiteral(this.config.appEnv ?? '');
    return [`serviceName = '${serviceName}'`, `env = '${env}'`];
  }

  private isOwnAuditEvent(props: ISeqAuditLogProperties): boolean {
    return (
      props.auditLogType === ELogType.AUDIT_LOG &&
      props.serviceName === this.config.seqServiceName &&
      props.env === this.config.appEnv
    );
  }

  private getSeqHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.config.seqApiKey) {
      headers['X-Seq-ApiKey'] = this.config.seqApiKey;
    }
    return headers;
  }

  /**
   * Seq `/api/data` returns `Rows` as `[[count]]` or occasionally a scalar.
   */
  parseSeqCountResult(rows: unknown): number {
    if (rows === undefined || rows === null) {
      return 0;
    }
    if (Array.isArray(rows)) {
      const first = rows[0];
      if (Array.isArray(first)) {
        return Number(first[0] ?? 0);
      }
      return Number(first ?? 0);
    }
    return Number(rows);
  }

  /**
   * Seq returns `Properties` as `[{Name, Value}, ...]`. Flatten to an object
   * keyed by Name for ergonomic access.
   */
  convertPropertiesToObject(properties: SeqProperty[]): ISeqAuditLogProperties {
    const obj: Record<string, unknown> = {};
    for (const prop of properties) {
      obj[prop.Name] = prop.Value;
    }
    return obj as ISeqAuditLogProperties;
  }
}
