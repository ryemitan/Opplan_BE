import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { EActivityType } from '@common/enums/activity-type.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

// *deprecated*
// export class GetActivitiesByOpDto extends PaginationDto {
//   @ApiProperty({
//     example: 'test',
//     description: 'user first or last name',
//     required: false,
//   })
//   @IsOptional()
//   @IsNotEmpty()
//   @Transform(({ value }) => value.toLowerCase())
//   @MinLength(1)
//   search?: string;

//   @ApiProperty({
//     example: EActivityType.ACTIVITY,
//     description: 'Activity type',
//     required: false,
//   })
//   @IsOptional()
//   @IsNotEmpty()
//   @IsEnum(EActivityType)
//   type?: EActivityType;

//   @ApiProperty({
//     example: 77,
//     description: 'Entity id',
//     required: true,
//   })
//   @Transform(({ value }) => +value)
//   @IsNumber()
//   entityId: number;

//   @ApiProperty({
//     example: EOperationPlanEntityType.DEPARTMENT,
//     description: 'Entity type',
//     required: true,
//   })
//   @IsEnum(EOperationPlanEntityType)
//   entityType: EOperationPlanEntityType;

//   @ApiProperty({
//     example: true,
//     description: 'Flag to show which activities to return',
//     required: true,
//   })
//   @Transform(({ value }) => value === 'true')
//   @IsBoolean()
//   onlyEntityActivities: boolean;
// }
