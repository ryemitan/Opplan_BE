import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { ApiProperty } from '@nestjs/swagger';

export class PaginationOutputEntity<T> implements IPaginationOutput<T> {
  @ApiProperty({ isArray: true })
  rows: T[];

  @ApiProperty()
  count: number;
}
