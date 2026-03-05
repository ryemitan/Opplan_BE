import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { IGetObjectiveEntitiesParams } from '@modules/objective/interfaces/manipulate-objective.interface';

export class GetAllEntitiesDto
  extends PaginationDto
  implements IGetObjectiveEntitiesParams
{
  @ApiProperty({
    example: 'test',
    description: 'search text',
    required: false,
  })
  @IsOptional()
  @IsString()
  search: string;
}
