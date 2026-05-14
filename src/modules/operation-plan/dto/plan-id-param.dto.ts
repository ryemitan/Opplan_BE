import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId, IsNotEmpty } from 'class-validator';

export class PlanIdParamDto {
  @ApiProperty({ description: 'Main operation plan Mongo id' })
  @IsMongoId()
  @IsNotEmpty()
  planId: string;
}
