import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';
import { IsNextYear } from '@common/validation/custom-validation-functions';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EDepartmentType } from '@common/enums/department';
import { Type } from 'class-transformer';

export class CreateOperationPlanDto {
  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: `entity type(${Object.values(EOperationPlanEntityType).join()})`,
    required: false,
  })
  @IsOptional()
  @IsEnum(EDepartmentType)
  entityType: EOperationPlanEntityType;

  @ApiProperty({
    example: 1,
    description: 'entity id',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  entityId: number;

  @ApiProperty({
    example: new Date().getFullYear() + 1,
    description: 'The year coming next the current year (upcoming year)',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  @IsNextYear({
    message: 'Year must be the next year relative to the current year.',
  })
  year: number;

  @ApiProperty({
    example: 'test',
    description: 'according to the prebuilt OP template',
    required: false,
  })
  @IsString()
  subsection: string;

  @ApiProperty({
    example: 'test',
    description: 'operation plan description',
    required: false,
  })
  @IsString()
  description: string;

  @ApiProperty({
    example: 'html',
    description: 'operation plan HTML',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  opPlanHTML: string;

  @ApiProperty({ type: 'string', format: 'binary', required: false })
  @IsOptional()
  image?: string;
}
