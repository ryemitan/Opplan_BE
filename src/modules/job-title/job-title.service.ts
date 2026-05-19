import { User } from '@common/database/models/user.model';
import { JOB_TITLE_ERROR_VOCABULARY } from '@common/error-vocabularies/job-title.error.vocabulary';
import { CreateJobTitleDto } from '@modules/job-title/dto/create-job-title.dto';
import { GetAllJobTitlesDto } from '@modules/job-title/dto/get-all-job-titles.dto';
import { UpdateJobTitleDto } from '@modules/job-title/dto/update-job-title.dto';
import { JobTitleRepository } from '@modules/job-title/job-title.repository';
import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
} from '@nestjs/common';
import { WhereOptions } from 'sequelize';
import { IJobTitleBase } from '@common/interfaces/job-title.interface';
import { UserRepository } from '@modules/user/user.repository';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';

@Injectable()
export class JobTitleService {
  constructor(
    private readonly jobTitleRepository: JobTitleRepository,
    private readonly userRepository: UserRepository,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  async create(data: CreateJobTitleDto, sessionUser?: User) {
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

    const created = await this.jobTitleRepository.create(data);

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      this.auditLogService.logCreate({
        entityType: EAuditEntity.JOB_TITLE,
        entityId: (created as { id?: number })?.id ?? 0,
        entityName: data.fullName,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: {},
        snapshot: { shortName: data.shortName, fullName: data.fullName },
      });
    }

    return created;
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

  async update(id: number, data: UpdateJobTitleDto, sessionUser?: User) {
    const jobTitle = await this.jobTitleRepository.findOne(id);
    const before = {
      shortName: jobTitle?.shortName,
      fullName: jobTitle?.fullName,
    };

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

    const updated = await this.jobTitleRepository.update(
      { ...data },
      { where: { id } },
    );

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx) {
      const after = {
        shortName: data.shortName ?? before.shortName,
        fullName: data.fullName ?? before.fullName,
      };
      const changes = this.auditLogService.diffChanges(before, after, [
        'shortName',
        'fullName',
      ]);
      this.auditLogService.logUpdate({
        entityType: EAuditEntity.JOB_TITLE,
        entityId: id,
        entityName: after.fullName,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: {},
        changes,
        snapshot: {
          shortName: after.shortName,
          fullName: after.fullName,
        },
      });
    }

    return updated;
  }

  async delete(id: number, sessionUser?: User) {
    const usersWithJobTitle = await this.userRepository.count({
      jobTitleId: id,
    } as WhereOptions<User>);

    if (usersWithJobTitle > 0) {
      throw new BadRequestException(
        JOB_TITLE_ERROR_VOCABULARY.JOB_TITLE_IN_USE,
      );
    }
    const existing = await this.jobTitleRepository.findOne(id);
    const result = await this.jobTitleRepository.delete({ where: { id } });

    const actorCtx = await this.auditActorContext.forUser(sessionUser);
    if (actorCtx && existing) {
      this.auditLogService.logDelete({
        entityType: EAuditEntity.JOB_TITLE,
        entityId: id,
        entityName: existing.fullName,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: {},
        snapshot: {
          shortName: existing.shortName,
          fullName: existing.fullName,
        },
      });
    }

    return result;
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
