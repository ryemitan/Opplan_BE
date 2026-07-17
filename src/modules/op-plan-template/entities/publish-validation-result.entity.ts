import { ApiProperty } from '@nestjs/swagger';

/**
 * Response of `POST /op-plan-templates/:id/publish/validate` — the dry-run
 * publish gate. Always `{ valid: true }` on a 200; any failure surfaces as the
 * exact same 4xx the real publish would throw (title format, mandatory
 * elements, required config, and — when a year is supplied — year availability).
 */
export class PublishValidationResultEntity {
  @ApiProperty({ example: true })
  valid: boolean;
}
