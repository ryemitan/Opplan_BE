import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';

export interface IFullDbWorkProgram {
  id: number;
  name: string;
  departments: Pick<Department, 'id' | 'shortName'>[] | [];
  divisions: Pick<Division, 'id' | 'shortName'>[] | [];
}
