import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';

const ALL_AUDIT_ACTIONS = Object.values(EAuditAction) as EAuditAction[];
const ALL_AUDIT_ENTITIES = Object.values(EAuditEntity) as EAuditEntity[];

/** Repeated query keys, comma-separated string, or empty → unique list; all values selected → undefined. */
function parseOptionalEnumMultiQuery<T extends string>(
  value: unknown,
  allValues: readonly T[],
): T[] | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const raw = Array.isArray(value)
    ? value.flatMap((v) => String(v).split(','))
    : String(value).split(',');
  const parts = raw.map((s) => s.trim()).filter(Boolean) as T[];
  if (!parts.length) {
    return undefined;
  }
  const unique = [...new Set(parts)];
  if (
    unique.length === allValues.length &&
    allValues.every((v) => unique.includes(v))
  ) {
    return undefined;
  }
  return unique;
}

@ValidatorConstraint({ name: 'auditLogDateRange', async: false })
class AuditLogDateRangeConstraint implements ValidatorConstraintInterface {
  validate(_: unknown, args: ValidationArguments): boolean {
    const obj = args.object as GetAuditLogsDto;
    if (!obj.dateFrom || !obj.dateTo) {
      return true;
    }
    const from = Date.parse(obj.dateFrom);
    const to = Date.parse(obj.dateTo);
    if (Number.isNaN(from) || Number.isNaN(to)) {
      return true;
    }
    return from <= to;
  }

  defaultMessage(): string {
    return 'dateFrom must be before or equal to dateTo';
  }
}

@ValidatorConstraint({ name: 'auditLogDateValue', async: false })
class AuditLogDateValueConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (value === undefined || value === null || value === '') {
      return true;
    }
    if (typeof value !== 'string') {
      return false;
    }
    return !Number.isNaN(Date.parse(value));
  }

  defaultMessage(): string {
    return 'must be a valid ISO date or datetime';
  }
}

export class GetAuditLogsDto extends PaginationDto {
  @ApiProperty({
    example: 'operations',
    description:
      'Case-insensitive search across table columns (min 2 characters)',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  @IsString()
  @MinLength(2)
  search?: string;

  @ApiProperty({
    example: '2026-05-01',
    description: 'Inclusive start of date range (ISO date or datetime)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Validate(AuditLogDateValueConstraint)
  dateFrom?: string;

  @ApiProperty({
    example: '2026-05-15',
    description:
      'Inclusive end of date range (ISO date or datetime; date-only values use end of day UTC)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Validate(AuditLogDateValueConstraint)
  @Validate(AuditLogDateRangeConstraint)
  dateTo?: string;

  @ApiProperty({
    enum: EAuditAction,
    isArray: true,
    example: [EAuditAction.CREATE, EAuditAction.UPDATE],
    description:
      'Filter by action types. Repeat param or comma-separated. Omitted, empty, or all values = no filter.',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) =>
    parseOptionalEnumMultiQuery(value, ALL_AUDIT_ACTIONS),
  )
  @IsArray()
  @IsEnum(EAuditAction, { each: true })
  actionTypes?: EAuditAction[];

  @ApiProperty({
    enum: EAuditEntity,
    isArray: true,
    example: [EAuditEntity.DIVISION],
    description:
      'Filter by affected area (entity type). Repeat param or comma-separated. Omitted, empty, or all values = no filter.',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) =>
    parseOptionalEnumMultiQuery(value, ALL_AUDIT_ENTITIES),
  )
  @IsArray()
  @IsEnum(EAuditEntity, { each: true })
  affectedAreas?: EAuditEntity[];
}
