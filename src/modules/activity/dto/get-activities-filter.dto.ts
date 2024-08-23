import { PaginationDto } from '@common/validation/common.dto';
import {
  EActivityType,
  EResponsibleEntityType,
} from '@common/enums/activity-type.enum';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class GetActivitiesFilterDto extends PaginationDto {
  @IsOptional()
  @IsEnum(EActivityType)
  type?: EActivityType;

  @IsOptional()
  @IsString()
  search?: string;

  @ApiProperty({
    example: [1, 2, 3],
    description: 'array of activity ids to exclude',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @IsArray()
  @ArrayNotEmpty()
  @Type(() => Number)
  @IsInt({ each: true })
  exclude?: number[];

  @ApiProperty({
    example: 1,
    description: 'Division/Department entity id',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  responsibleEntityId?: number;

  @ApiProperty({
    example: EResponsibleEntityType.DIVISION,
    description: `Responsible entity type ${Object.values(EResponsibleEntityType).join(' ,')}`,
    required: false,
  })
  @IsOptional()
  @IsEnum(EResponsibleEntityType)
  responsibleEntityType?: EResponsibleEntityType;
}
