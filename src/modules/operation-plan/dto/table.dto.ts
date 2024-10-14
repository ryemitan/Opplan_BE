import { ColumnDto } from '@modules/operation-plan/dto/column.dto';

export class TableDto {
  columns: ColumnDto;
  data: Record<string, string>[];
}
