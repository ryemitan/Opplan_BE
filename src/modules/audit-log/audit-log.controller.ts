import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { GetUser } from '@common/decorators/get-user.decorator';
import { CheckPermission } from '@common/decorators/permission.decorator';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { AuditLogPermissionEntity } from '@common/permissions/entities';
import { User } from '@common/database/models/user.model';
import { ApiPagePaginatedRes } from '@common/open-api/decorators/api-page-pagineted-res.decorator';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { GetAuditLogsDto } from '@modules/audit-log/dto/get-audit-logs.dto';
import { AuditLogIdDto } from '@modules/audit-log/dto/audit-log-id.dto';
import {
  AuditLogDetailsDto,
  AuditLogListItemDto,
} from '@modules/audit-log/dto/audit-log.dto';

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

  @Get(':id')
  @ApiOkResponse({ type: AuditLogDetailsDto })
  @CheckPermission(EPermissionAction.READ, AuditLogPermissionEntity)
  getAuditLogDetails(@Param() params: AuditLogIdDto, @GetUser() user: User) {
    return this.auditLogService.getAuditLogDetails(params.id, user);
  }
}
