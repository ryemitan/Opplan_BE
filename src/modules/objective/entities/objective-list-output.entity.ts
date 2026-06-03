import { ApiProperty } from '@nestjs/swagger';
import { ObjectiveEntity } from '@modules/objective/entities/objective.entity';

export class ObjectiveListOutputEntity {
  @ApiProperty({ isArray: true, type: ObjectiveEntity })
  rows: ObjectiveEntity[];

  @ApiProperty()
  count: number;

  @ApiProperty()
  activeCount: number;

  @ApiProperty()
  retiredCount: number;
}
