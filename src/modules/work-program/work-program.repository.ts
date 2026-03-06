import { Injectable } from '@nestjs/common';
import { WorkProgram } from '@common/database/models/work-program.model';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { IFullDbWorkProgram } from './interfaces/full-db-work-program.interface';
import { Subsidiary } from '@common/database/models/subsidiary.model';

@Injectable()
export class WorkProgramRepository {
  constructor() {}

  async findMany(): Promise<IFullDbWorkProgram[]> {
    return await WorkProgram.findAll({
      attributes: ['id', 'name'],
      include: [
        {
          model: Department,
          as: 'departments',
          required: false,
          attributes: ['id', 'shortName'],
          through: { attributes: [] },
        },
        {
          model: Division,
          as: 'divisions',
          required: false,
          attributes: ['id', 'shortName'],
          through: { attributes: [] },
        },
        {
          model: Subsidiary,
          as: 'subsidiaries',
          required: false,
          attributes: ['id', 'shortName'],
          through: { attributes: [] },
        },
      ],
      order: [['id', 'ASC']],
    });
  }
}
