import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EObjectiveRetirementStatus } from '@modules/objective/enums/objective-retirement-status.enum';

export class GetObjectiveListDto extends PaginationDto {
  @ApiProperty({
    example: 'test',
    description: 'user first or last name',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase())
  @MinLength(1)
  search?: string;

  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: `entity type(${Object.values(EOperationPlanEntityType).join()})`,
    required: false,
  })
  @IsOptional()
  @IsEnum(EOperationPlanEntityType)
  @ValidateIf((o) => o.entityId !== undefined)
  entityType?: EOperationPlanEntityType;

  @ApiProperty({
    example: 1,
    description: 'entity id',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @ValidateIf((o) => o.entityType !== undefined)
  entityId?: number;

  @ApiProperty({
    example: 5,
    description: 'tier id',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  tierId?: number;

  @ApiProperty({
    example: EObjectiveRetirementStatus.ACTIVE,
    description: `retirement status (${Object.values(EObjectiveRetirementStatus).join()})`,
    required: false,
    enum: EObjectiveRetirementStatus,
    default: EObjectiveRetirementStatus.ACTIVE,
  })
  @IsOptional()
  @IsEnum(EObjectiveRetirementStatus)
  retirementStatus?: EObjectiveRetirementStatus;
}
