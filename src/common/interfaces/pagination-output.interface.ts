import { Department } from '@common/database/models/department.model';

export interface IPaginationOutput<T> {
  rows: T[];
  count: number;
}
