import { IJobTitle } from '@modules/job-title/interfaces/job-title.interface';
import { JobTitleRepository } from '@modules/job-title/job-title.repository';
import { Injectable } from '@nestjs/common';

@Injectable()
export class JobTitleService {
  constructor(private readonly jobTitleRepository: JobTitleRepository) {}

  async create(data: IJobTitle) {
    return this.jobTitleRepository.create(data);
  }
}
