import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { GetOpPlanTemplateListDto } from '@modules/op-plan-template/dto/get-op-plan-template-list.dto';
import { CreateOpPlanTemplateDto } from '@modules/op-plan-template/dto/create-op-plan-template.dto';
import { UpdateOpPlanTemplateDto } from '@modules/op-plan-template/dto/update-op-plan-template.dto';
import { DuplicateOpPlanTemplateDto } from '@modules/op-plan-template/dto/duplicate-op-plan-template.dto';
import {
  OpPlanTemplateEntity,
  OpPlanTemplateDetailsEntity,
} from '@modules/op-plan-template/entities/op-plan-template.entity';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { OpPlanTemplate } from '@common/database/schemas/op-plan-template.schema';
import { User } from '@common/database/models/user.model';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';
import { RedisService, TemplateEditLock } from '@modules/redis/redis.service';

@Injectable()
export class OpPlanTemplateService {
  constructor(
    private readonly opPlanTemplateRepository: OpPlanTemplateRepository,
    private readonly redisService: RedisService,
  ) {}

  async findAll(
    dto: GetOpPlanTemplateListDto,
  ): Promise<PaginationOutputEntity<OpPlanTemplateEntity>> {
    const result = await this.opPlanTemplateRepository.findAll(dto);
    const locks = await this.redisService.getTemplateEditLocks(
      result.rows.map((row) => row.id),
    );
    result.rows.forEach((row) => {
      row.editingUser = locks.get(row.id) ?? null;
    });
    return result;
  }

  async create(
    dto: CreateOpPlanTemplateDto,
    user: User,
  ): Promise<OpPlanTemplateEntity> {
    await this.validateUniqueName(dto.name);

    const created = await this.opPlanTemplateRepository.create({
      name: dto.name,
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
      createdByUser: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });

    return this.toEntity(created);
  }

  async findOne(id: string): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.getTemplateOrThrow(id);
    const entity = this.toDetailsEntity(doc);
    entity.editingUser = await this.redisService.getTemplateEditLock(id);
    return entity;
  }

  async update(
    id: string,
    dto: UpdateOpPlanTemplateDto,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.getTemplateOrThrow(id);

    if (doc.status === EOpPlanTemplateStatus.PUBLISHED) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED,
      );
    }

    const lock = await this.redisService.getTemplateEditLock(id);
    if (lock && lock.id !== user.id) {
      // The user's lock expired and the template was taken over by someone
      // else while their builder was still open (auto-save edge case). The
      // current holder is returned in the body so the UI can name them.
      throw new ConflictException({
        ...OP_PLAN_TEMPLATE_ERROR_VOCABULARY.EDITING_SESSION_EXPIRED,
        editingUser: lock,
      });
    }

    await this.validateUniqueName(dto.name, id);

    const updateData: Record<string, unknown> = {
      name: dto.name,
      sections: dto.sections as unknown as Record<string, unknown>[],
      changedByUser: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };

    if (dto.opPlanTitleFormat !== undefined) {
      updateData.opPlanTitleFormat = dto.opPlanTitleFormat;
    }

    const updated = await this.opPlanTemplateRepository.updateById(
      id,
      updateData,
    );

    // Each save acts as a heartbeat: refresh the lock and restart its TTL.
    const holder = this.toLockHolder(user);
    await this.redisService.setTemplateEditLock(id, holder);

    const entity = this.toDetailsEntity(updated!);
    entity.editingUser = holder;
    return entity;
  }

  async acquireLock(id: string, user: User): Promise<void> {
    const doc = await this.getTemplateOrThrow(id);

    if (doc.status === EOpPlanTemplateStatus.PUBLISHED) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED,
      );
    }

    const holder = this.toLockHolder(user);
    const acquired = await this.redisService.acquireTemplateEditLockIfFree(
      id,
      holder,
    );
    if (acquired) {
      return;
    }

    await this.assertNotLockedByAnother(id, user);

    // Lock is free (expired between the two calls) or already ours — (re)take it.
    await this.redisService.setTemplateEditLock(id, holder);
  }

  async releaseLock(id: string, user: User): Promise<void> {
    await this.getTemplateOrThrow(id);

    const lock = await this.redisService.getTemplateEditLock(id);
    if (lock && lock.id !== user.id) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_LOCKED_BY_USER,
      );
    }

    // Idempotent: a lock that already expired (TTL) is simply a no-op.
    await this.redisService.deleteTemplateEditLock(id);
  }

  async delete(id: string, user: User): Promise<void> {
    const doc = await this.getTemplateOrThrow(id);

    if (doc.status === EOpPlanTemplateStatus.PUBLISHED) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED,
      );
    }

    await this.assertNotLockedByAnother(id, user);

    await this.opPlanTemplateRepository.deleteById(id);
    await this.redisService.deleteTemplateEditLock(id);
  }

  async duplicate(
    id: string,
    dto: DuplicateOpPlanTemplateDto,
    user: User,
  ): Promise<OpPlanTemplateEntity> {
    const source = await this.opPlanTemplateRepository.findById(id);
    if (!source) {
      throw new NotFoundException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND,
      );
    }

    await this.validateUniqueName(dto.name);

    const { _id, __v, createdAt, updatedAt, editingUser, ...sourceData } =
      source.toObject() as Record<string, unknown>;

    const created = await this.opPlanTemplateRepository.create({
      ...sourceData,
      name: dto.name,
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
      createdByUser: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      changedByUser: null,
    });

    return this.toEntity(created);
  }

  private async getTemplateOrThrow(id: string): Promise<OpPlanTemplate> {
    const doc = await this.opPlanTemplateRepository.findById(id);
    if (!doc) {
      throw new NotFoundException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND,
      );
    }
    return doc;
  }

  private async validateUniqueName(
    name: string,
    excludeId?: string,
  ): Promise<void> {
    let exists: boolean;
    if (excludeId) {
      exists = await this.opPlanTemplateRepository.existsByNameExcludingId(
        name,
        excludeId,
      );
    } else {
      exists = await this.opPlanTemplateRepository.existsByName(name);
    }
    if (exists) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NAME_ALREADY_EXISTS,
      );
    }
  }

  private toEntity(doc: OpPlanTemplate): OpPlanTemplateEntity {
    return {
      id: String(doc._id),
      name: doc.name,
      status: doc.status,
      year: doc.year ?? null,
      updatedAt: doc.updatedAt ?? null,
      changedByUser: doc.changedByUser ?? null,
      createdAt: doc.createdAt ?? null,
      createdByUser: doc.createdByUser ?? null,
      // Populated from Redis by the calling method; null until then.
      editingUser: null,
      opPlanTitleFormat:
        (doc.opPlanTitleFormat as unknown as TitleFormat) ?? null,
    };
  }

  private async assertNotLockedByAnother(
    id: string,
    user: User,
  ): Promise<void> {
    const lock = await this.redisService.getTemplateEditLock(id);
    if (lock && lock.id !== user.id) {
      throw new ConflictException({
        ...OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_LOCKED_BY_ANOTHER_USER,
        editingUser: lock,
      });
    }
  }

  private toLockHolder(user: User): TemplateEditLock {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  }

  private toDetailsEntity(doc: OpPlanTemplate): OpPlanTemplateDetailsEntity {
    return {
      ...this.toEntity(doc),
      sections: (doc.sections as Record<string, unknown>[]) ?? [],
    };
  }
}
