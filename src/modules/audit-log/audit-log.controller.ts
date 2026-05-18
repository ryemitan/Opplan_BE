import {
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { GetUser } from '@common/decorators/get-user.decorator';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { AuditLogPermissionEntity } from '@common/permissions/entities';
import { User } from '@common/database/models/user.model';
import { getCurrentDateStr } from '@common/helpers/date';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { GetAuditLogsDto } from '@modules/audit-log/dto/get-audit-logs.dto';
import { AuditLogIdDto } from '@modules/audit-log/dto/audit-log-id.dto';
import {
  AuditLogDetailsDto,
  AuditLogListItemDto,
} from '@modules/audit-log/dto/audit-log.dto';
import { AuditLogTimeZoneHeaderDto } from '@modules/audit-log/dto/audit-log-time-zone-header.dto';

@ApiTags('Audit Logs')
@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @ApiPagePaginatedRes(AuditLogListItemDto)
  @CheckPermission(EPermissionAction.READ, AuditLogPermissionEntity)
  getAuditLogs(@Query() query: GetAuditLogsDto, @GetUser() user: User) {
    return this.auditLogService.getAuditLogs(query, user);
  }

  @Get('export/xlsx')
  @ApiOperation({ summary: 'Export audit logs as XLSX' })
  @ApiHeader({
    name: 'x-time-zone',
    required: false,
    example: 'America/New_York',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'XLSX file download',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @CheckPermission(EPermissionAction.READ, AuditLogPermissionEntity)
  async exportAuditLogsXlsx(
    @Query() query: GetAuditLogsDto,
    @Headers() headers: AuditLogTimeZoneHeaderDto,
    @GetUser() user: User,
    @Res() res: Response,
  ): Promise<void> {
    const seqQuery = await this.auditLogService.validateListExport(query, user);

    res.setHeader(
      'Content-Disposition',
      `attachment; filename=Audit_Logs_${getCurrentDateStr()}.xlsx`,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    await this.auditLogService.generateAuditLogXlsx(
      seqQuery,
      headers['x-time-zone'],
      res,
    );
  }

  @Get('export/pdf')
  @ApiOperation({ summary: 'Export audit logs as PDF' })
  @ApiHeader({
    name: 'x-time-zone',
    required: false,
    example: 'America/New_York',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'PDF file download',
    content: {
      'application/pdf': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @CheckPermission(EPermissionAction.READ, AuditLogPermissionEntity)
  async exportAuditLogsPdf(
    @Query() query: GetAuditLogsDto,
    @Headers() headers: AuditLogTimeZoneHeaderDto,
    @GetUser() user: User,
    @Res() res: Response,
  ): Promise<void> {
    const doc = await this.auditLogService.generateAuditLogPdf(
      query,
      user,
      headers['x-time-zone'],
    );

    res.setHeader(
      'Content-Disposition',
      `attachment; filename=Audit_Logs_${getCurrentDateStr()}.pdf`,
    );
    res.setHeader('Content-Type', 'application/pdf');
    doc.pipe(res);
    doc.end();
  }

  @Get('export/csv')
  @ApiOperation({ summary: 'Export audit logs as CSV' })
  @ApiHeader({
    name: 'x-time-zone',
    required: false,
    example: 'America/New_York',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'CSV file download',
    content: {
      'text/csv': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @CheckPermission(EPermissionAction.READ, AuditLogPermissionEntity)
  async exportAuditLogsCsv(
    @Query() query: GetAuditLogsDto,
    @Headers() headers: AuditLogTimeZoneHeaderDto,
    @GetUser() user: User,
    @Res() res: Response,
  ): Promise<void> {
    const seqQuery = await this.auditLogService.validateListExport(query, user);

    res.setHeader(
      'Content-Disposition',
      `attachment; filename=Audit_Logs_${getCurrentDateStr()}.csv`,
    );
    res.setHeader('Content-Type', 'text/csv');

    await this.auditLogService.generateAuditLogCsv(
      seqQuery,
      headers['x-time-zone'],
      res,
    );
  }

  @Get('export/:id/pdf')
  @ApiOperation({ summary: 'Export audit log details as PDF' })
  @ApiHeader({
    name: 'x-time-zone',
    required: false,
    example: 'America/New_York',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'PDF file download',
    content: {
      'application/pdf': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @CheckPermission(EPermissionAction.READ, AuditLogPermissionEntity)
  async exportAuditLogDetailPdf(
    @Param() params: AuditLogIdDto,
    @Headers() headers: AuditLogTimeZoneHeaderDto,
    @GetUser() user: User,
    @Res() res: Response,
  ): Promise<void> {
    const doc = await this.auditLogService.generateAuditLogDetailPdf(
      params.id,
      user,
      headers['x-time-zone'],
    );

    res.setHeader(
      'Content-Disposition',
      `attachment; filename=Audit_Log_Details_${getCurrentDateStr()}.pdf`,
    );
    res.setHeader('Content-Type', 'application/pdf');
    doc.pipe(res);
    doc.end();
  }

  @Get(':id')
  @ApiOkResponse({ type: AuditLogDetailsDto })
  @CheckPermission(EPermissionAction.READ, AuditLogPermissionEntity)
  getAuditLogDetails(@Param() params: AuditLogIdDto, @GetUser() user: User) {
    return this.auditLogService.getAuditLogDetails(params.id, user);
  }
}
