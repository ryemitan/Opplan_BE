import { PaginationDto } from '@common/validation/common.dto';

export class ObjectivesFilterDto extends PaginationDto {
  divisionIds?: number[];
  departmentIds?: number[];
}
