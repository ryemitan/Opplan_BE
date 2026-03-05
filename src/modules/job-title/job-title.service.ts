import { User } from '@common/database/models/user.model';
import { JOB_TITLE_ERROR_VOCABULARY } from '@common/error-vocabularies/job-title.error.vocabulary';
import { CreateJobTitleDto } from '@modules/job-title/dto/create-job-title.dto';
import { GetAllJobTitlesDto } from '@modules/job-title/dto/get-all-job-titles.dto';
import { UpdateJobTitleDto } from '@modules/job-title/dto/update-job-title.dto';
import { JobTitleRepository } from '@modules/job-title/job-title.repository';
import { BadRequestException, Injectable } from '@nestjs/common';
import { WhereOptions } from 'sequelize';
import { IJobTitleBase } from '@common/interfaces/job-title.interface';
import { UserRepository } from '@modules/user/user.repository';

@Injectable()
export class JobTitleService {
  constructor(
    private readonly jobTitleRepository: JobTitleRepository,
    private readonly userRepository: UserRepository,
  ) {}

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

  async findAll(data: GetAllJobTitlesDto) {
    const result = await this.jobTitleRepository.findAndCountAllJobTitles({
      page: data.page,
      limit: data.limit,
      search: data.search,
    });
    return result;
  }

  async findOne(id: number) {
    const result = await this.jobTitleRepository.findById(id);
    return result;
  }

  async update(id: number, data: UpdateJobTitleDto) {
    const jobTitle = await this.jobTitleRepository.findOne(id);

    if (data.shortName && data.shortName !== jobTitle.shortName) {
      const shortNameExists = await this.jobTitleRepository.findByShortName(
        data.shortName,
      );
      if (shortNameExists) {
        throw new BadRequestException(
          JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_WITH_SUCH_SHORT_NAME_ALREADY_EXISTS,
        );
      }
    }

    if (data.fullName && data.fullName !== jobTitle.fullName) {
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
    const usersWithJobTitle = await this.userRepository.count({
      jobTitleId: id,
    } as WhereOptions<User>);

    if (usersWithJobTitle > 0) {
      throw new BadRequestException(
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_IN_USE,
      );
    }
    return this.jobTitleRepository.delete({ where: { id } });
  }

  async findAllByFullName(fullNames: string[]): Promise<IJobTitleBase[]> {
    return this.jobTitleRepository.findAllByFullName(fullNames);
  }

  getMissedJobTittles(
    jobTitlesFromRequest: string[],
    jobTitlesFromDb: IJobTitleBase[],
  ) {
    const foundStringsSet = new Set(
      jobTitlesFromDb.map((jobTitle) => jobTitle.fullName),
    );
    return jobTitlesFromRequest.filter((str) => !foundStringsSet.has(str));
  }
}
