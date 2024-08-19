import { ContentDto } from '@modules/operation-plan/dto/content.dto';
import { TableDto } from '@modules/operation-plan/dto/table.dto';

export class SectionDto {
  title: string;
  content?: ContentDto;
  table: TableDto;
}
