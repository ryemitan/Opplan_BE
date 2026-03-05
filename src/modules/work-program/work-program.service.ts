import { Injectable } from '@nestjs/common';
import { WorkProgramRepository } from './work-program.repository';
import { IFullDbWorkProgram } from './interfaces/full-db-work-program.interface';

@Injectable()
export class WorkProgramService {
  constructor(private workProgramRepository: WorkProgramRepository) {}

  async findMany(): Promise<IFullDbWorkProgram[]> {
    return await this.workProgramRepository.findMany();
  }
}
