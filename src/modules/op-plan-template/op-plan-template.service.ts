import { randomUUID } from 'crypto';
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
import { CreateOpPlanTemplateSectionDto } from '@modules/op-plan-template/dto/create-op-plan-template-section.dto';
import { UpdateOpPlanTemplateSectionDto } from '@modules/op-plan-template/dto/update-op-plan-template-section.dto';
import {
  OpPlanTemplateEntity,
  OpPlanTemplateDetailsEntity,
  TemplateSectionEntity,
  TemplateItemEntity,
} from '@modules/op-plan-template/entities/op-plan-template.entity';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { ESectionMoveDirection } from '@modules/op-plan-template/enums/section-move-direction.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import {
  TableItem,
  TemplateItem,
} from '@modules/op-plan-template/types/template-item.type';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { OpPlanTemplate } from '@common/database/schemas/op-plan-template.schema';
import { User } from '@common/database/models/user.model';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import {
  TitleFormat,
  TitleSegment,
} from '@modules/op-plan-template/types/title-format.type';
import { RedisService, TemplateEditLock } from '@modules/redis/redis.service';

type StoredSection = Record<string, unknown>;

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
    await this.assertEditableOrThrow(id, user);

    await this.validateUniqueName(dto.name, id);

    const sections = dto.sections as unknown as StoredSection[];
    if (sections.length === 0) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.AT_LEAST_ONE_SECTION_REQUIRED,
      );
    }
    this.validateSectionsUnique(sections);
    this.validateTableLabels(sections);

    const updateData: Record<string, unknown> = {
      name: dto.name,
      sections,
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

    const holder = await this.refreshLock(id, user);

    const entity = this.toDetailsEntity(updated!);
    entity.editingUser = holder;
    return entity;
  }

  async createSection(
    id: string,
    dto: CreateOpPlanTemplateSectionDto,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.assertEditableOrThrow(id, user);
    const sections = this.getSections(doc);

    const maxOrder = sections.reduce(
      (max, section) => Math.max(max, (section.order as number) ?? 0),
      0,
    );
    const newSection: StoredSection = {
      uid: randomUUID(),
      titleFormat: dto.titleFormat as unknown as TitleFormat,
      order: maxOrder + 1,
      items: [],
    };

    const nextSections = [...sections, newSection];
    this.validateSectionsUnique(nextSections);

    return this.persistSections(id, nextSections, user);
  }

  async updateSection(
    id: string,
    sectionUid: string,
    dto: UpdateOpPlanTemplateSectionDto,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.assertEditableOrThrow(id, user);
    const sections = this.getSections(doc);

    const index = sections.findIndex((section) => section.uid === sectionUid);
    if (index === -1) {
      throw new NotFoundException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NOT_FOUND,
      );
    }

    const nextSections = sections.map((section, i) =>
      i === index
        ? { ...section, titleFormat: dto.titleFormat as unknown as TitleFormat }
        : section,
    );
    this.validateSectionsUnique(nextSections);

    return this.persistSections(id, nextSections, user);
  }

  async deleteSection(
    id: string,
    sectionUid: string,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.assertEditableOrThrow(id, user);
    const sections = this.getSections(doc);

    if (!sections.some((section) => section.uid === sectionUid)) {
      throw new NotFoundException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NOT_FOUND,
      );
    }

    if (sections.length <= 1) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.AT_LEAST_ONE_SECTION_REQUIRED,
      );
    }

    // Re-compact `order` (1..n) after removal so positions stay contiguous.
    const nextSections = this.sortByOrder(
      sections.filter((section) => section.uid !== sectionUid),
    ).map((section, i) => ({ ...section, order: i + 1 }));

    return this.persistSections(id, nextSections, user);
  }

  async moveSection(
    id: string,
    sectionUid: string,
    direction: ESectionMoveDirection,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.assertEditableOrThrow(id, user);
    const sorted = this.sortByOrder(this.getSections(doc));

    const index = sorted.findIndex((section) => section.uid === sectionUid);
    if (index === -1) {
      throw new NotFoundException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NOT_FOUND,
      );
    }

    const neighbourIndex =
      direction === ESectionMoveDirection.UP ? index - 1 : index + 1;

    // No-op at the boundaries (first section up / last section down).
    if (neighbourIndex < 0 || neighbourIndex >= sorted.length) {
      const entity = this.toDetailsEntity(doc);
      entity.editingUser = await this.redisService.getTemplateEditLock(id);
      return entity;
    }

    const current = sorted[index];
    const neighbour = sorted[neighbourIndex];
    const swapped = sorted.map((section) => {
      if (section.uid === current.uid) {
        return { ...section, order: neighbour.order };
      }
      if (section.uid === neighbour.uid) {
        return { ...section, order: current.order };
      }
      return section;
    });

    return this.persistSections(id, swapped, user);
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

  /**
   * Guards every editing operation (full update + per-section CUD): the
   * template must exist, be Unpublished, and not be locked by another user.
   * Returns the loaded document on success.
   */
  private async assertEditableOrThrow(
    id: string,
    user: User,
  ): Promise<OpPlanTemplate> {
    const doc = await this.getTemplateOrThrow(id);

    if (doc.status === EOpPlanTemplateStatus.PUBLISHED) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_IS_PUBLISHED,
      );
    }

    const lock = await this.redisService.getTemplateEditLock(id);
    if (lock && lock.id !== user.id) {
      // The user's lock expired and the template was taken over by someone
      // else while their builder was still open. The current holder is
      // returned in the body so the UI can name them.
      throw new ConflictException({
        ...OP_PLAN_TEMPLATE_ERROR_VOCABULARY.EDITING_SESSION_EXPIRED,
        editingUser: lock,
      });
    }

    return doc;
  }

  /** Refresh the holder's lock and restart its TTL after a successful write. */
  private async refreshLock(id: string, user: User): Promise<TemplateEditLock> {
    const holder = this.toLockHolder(user);
    await this.redisService.setTemplateEditLock(id, holder);
    return holder;
  }

  private getSections(doc: OpPlanTemplate): StoredSection[] {
    return [...((doc.sections as StoredSection[]) ?? [])];
  }

  // Sort a copy of the sections by `order` ascending (missing order treated as
  // 0). Copies first because Array.prototype.sort mutates in place.
  private sortByOrder(sections: StoredSection[]): StoredSection[] {
    return [...sections].sort(
      (a, b) => ((a.order as number) ?? 0) - ((b.order as number) ?? 0),
    );
  }

  private getSectionItems(section: StoredSection): TemplateItem[] {
    return [...((section.items as TemplateItem[]) ?? [])];
  }

  // Sort a copy of a section's items by `order` ascending (missing order
  // treated as 0). Copies first because Array.prototype.sort mutates in place.
  private sortItemsByOrder(items: TemplateItem[]): TemplateItem[] {
    return [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  private async persistSections(
    id: string,
    sections: StoredSection[],
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const updated = await this.opPlanTemplateRepository.updateById(id, {
      sections,
      changedByUser: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });

    const holder = await this.refreshLock(id, user);

    const entity = this.toDetailsEntity(updated!);
    entity.editingUser = holder;
    return entity;
  }

  /**
   * Section names must be unique within a template. Comparison is structural:
   * identical sequences of segments collide regardless of sample data — text
   * is trimmed + case-insensitive, tokens compare by identity.
   */
  private validateSectionsUnique(sections: StoredSection[]): void {
    const seen = new Set<string>();
    for (const section of sections) {
      const key = this.sectionTitleKey(
        (section.titleFormat as TitleFormat) ?? [],
      );
      if (seen.has(key)) {
        throw new ConflictException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SECTION_NAME_ALREADY_EXISTS,
        );
      }
      seen.add(key);
    }
  }

  /**
   * AC 2.1 (AOP-6606): a table label is optional while a section holds a
   * single Table element, but when a section holds two or more, every one of
   * them must carry a trimmed non-empty label. Only the bulk update can
   * introduce a violation — the per-section endpoints never write `items[]`
   * content.
   */
  private validateTableLabels(sections: StoredSection[]): void {
    for (const section of sections) {
      const tables = this.getSectionItems(section).filter(
        (item): item is TableItem => item.type === ETemplateItemType.TABLE,
      );
      if (tables.length < 2) {
        continue;
      }
      if (tables.some((table) => !table.label?.trim())) {
        throw new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TABLE_LABEL_REQUIRED,
        );
      }
    }
  }

  // Canonical comparison key for a section title: order-sensitive, with text
  // segments trimmed + lowercased and tokens compared by identity. Two titles
  // are duplicates iff their keys are equal.
  private sectionTitleKey(titleFormat: TitleFormat): string {
    return JSON.stringify(
      titleFormat.map((segment: TitleSegment) =>
        segment.kind === 'token'
          ? { k: 'token', token: segment.token }
          : { k: 'text', value: segment.value.trim().toLowerCase() },
      ),
    );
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
      sections: this.toSectionEntities((doc.sections as StoredSection[]) ?? []),
    };
  }

  private toSectionEntities(
    sections: StoredSection[],
  ): TemplateSectionEntity[] {
    return this.sortByOrder(sections).map((section, index) =>
      this.toSectionEntity(section, index),
    );
  }

  private toSectionEntity(
    section: StoredSection,
    index: number,
  ): TemplateSectionEntity {
    const rawTitleFormat = section.titleFormat as TitleFormat | undefined;
    // Tolerate legacy sections that stored a plain `title` string.
    const legacyTitle = section.title as string | undefined;
    const titleFormat: TitleFormat =
      rawTitleFormat ??
      (legacyTitle ? [{ kind: 'text', value: legacyTitle }] : []);

    return {
      uid: section.uid as string,
      titleFormat,
      order: (section.order as number) ?? index + 1,
      // Serial number is render-time, always derived from position.
      serialNumber: index + 1,
      items: this.toItemEntities(this.getSectionItems(section)),
    };
  }

  // Exhaustive switch on `item.type` — a new TemplateItem member is a compile
  // error here until it gets a mapping branch.
  private toItemEntities(items: TemplateItem[]): TemplateItemEntity[] {
    // Tolerate stored items whose `type` predates the current union (e.g.
    // `subsection-name` docs written before the 2026-07-07 contract rework):
    // mapping them would emit `undefined`/null entries, so drop them from the
    // read model instead. The write path only ever persists union members.
    const knownItems = items.filter((item) =>
      Object.values(ETemplateItemType).includes(item.type),
    );

    // Serial numbers are render-time and count Subsection Name elements only:
    // a Text Area sitting between two subsections does not consume a number.
    let subsectionCount = 0;

    return this.sortItemsByOrder(knownItems).map((item, index) => {
      const base = {
        uid: item.uid,
        order: item.order ?? index + 1,
        label: item.label ?? '',
        required: item.required ?? false,
      };

      switch (item.type) {
        case ETemplateItemType.DESCRIPTION:
          return {
            ...base,
            type: item.type,
            predefinedText: item.predefinedText ?? '',
          };
        case ETemplateItemType.TABLE:
          // Tables are never numbered — they do not consume a subsection
          // serial number.
          return {
            ...base,
            type: item.type,
            columns: item.columns ?? [],
          };
        case ETemplateItemType.SUBSECTION:
          subsectionCount += 1;
          return {
            ...base,
            type: item.type,
            predefinedText: item.predefinedText ?? [],
            serialNumber: subsectionCount,
          };
      }
    });
  }
}
