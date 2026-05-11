import { forwardRef, Global, Module } from '@nestjs/common';
import { UserModule } from '@modules/user/user.module';
import { DepartmentModule } from '@modules/department/department.module';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { AuditLogController } from '@modules/audit-log/audit-log.controller';

/**
 * Global so any domain service can inject `AuditLogService` without each module
 * having to declare an explicit import. `forwardRef` on UserModule and
 * DepartmentModule guards against circular imports (those modules already
 * pull in cross-cutting services).
 */
@Global()
@Module({
  imports: [forwardRef(() => UserModule), forwardRef(() => DepartmentModule)],
  controllers: [AuditLogController],
  providers: [AuditLogService],
  exports: [AuditLogService],
})
export class AuditLogModule {}
