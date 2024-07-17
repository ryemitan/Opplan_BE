import { JOB_TITLE_ERROR_VOCABULARY } from '@common/error-vocabularies/job-title.error.vocabulary';
import { PaginationDto } from '@common/validation/common.dto';
import { IJobTitle } from '@modules/job-title/interfaces/job-title.interface';
import { JobTitleRepository } from '@modules/job-title/job-title.repository';
import { BadRequestException, Injectable } from '@nestjs/common';

@Injectable()
export class JobTitleService {
  constructor(private readonly jobTitleRepository: JobTitleRepository) {}

  async create(data: IJobTitle) {
    const shortNameExists = await this.jobTitleRepository.findByShortName(
      data.shortName,
    );
    if (shortNameExists) {
      throw new BadRequestException(
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_SHORT_NAME_ALREADY_EXISTS,
      );
    }

    const fullNameExists = await this.jobTitleRepository.findByFullName(
      data.fullName,
    );
    if (fullNameExists) {
      throw new BadRequestException(
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_FULL_NAME_ALREADY_EXISTS,
      );
    }

    return this.jobTitleRepository.create(data);
  }

  async findAll(data: PaginationDto) {
    return this.jobTitleRepository.findAndCountAll({
      page: data.page,
      limit: data.limit,
      order: [['fullName', 'ASC']],
    });
  }
}
