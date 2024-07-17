import { JOB_TITLE_ERROR_VOCABULARY } from '@common/error-vocabularies/job-title.error.vocabulary';
import { PaginationDto } from '@common/validation/common.dto';
import { CreateJobTitleDto } from '@modules/job-title/dto/create-job-title.dto';
import { UpdateJobTitleDto } from '@modules/job-title/dto/update-job-title.dto';
import { JobTitleRepository } from '@modules/job-title/job-title.repository';
import { BadRequestException, Injectable } from '@nestjs/common';

@Injectable()
export class JobTitleService {
  constructor(private readonly jobTitleRepository: JobTitleRepository) {}

  async create(data: CreateJobTitleDto) {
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

  async update(id: number, data: UpdateJobTitleDto) {
    if (data.shortName) {
      const shortNameExists = await this.jobTitleRepository.findByShortName(
        data.shortName,
      );
      if (shortNameExists) {
        throw new BadRequestException(
          JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_SHORT_NAME_ALREADY_EXISTS,
        );
      }
    }

    if (data.fullName) {
      const fullNameExists = await this.jobTitleRepository.findByFullName(
        data.fullName,
      );
      if (fullNameExists) {
        throw new BadRequestException(
          JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_FULL_NAME_ALREADY_EXISTS,
        );
      }
    }

    return this.jobTitleRepository.update({ ...data }, { where: { id } });
  }

  async delete(id: number) {
    return this.jobTitleRepository.delete({ where: { id } });
  }
}
