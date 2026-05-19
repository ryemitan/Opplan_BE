import { PaginationDto } from '@common/validation/common.dto';

/**
 * Audit logs list query.
 *
 * Search, filters, and export are explicit out-of-scope follow-up tickets,
 * so only pagination fields are exposed here.
 */
export class GetAuditLogsDto extends PaginationDto {}
