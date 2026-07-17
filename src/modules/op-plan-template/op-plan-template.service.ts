import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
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
import { DefaultBudgetStructureEntity } from '@modules/op-plan-template/entities/default-budget-structure.entity';
import { AvailableYearsEntity } from '@modules/op-plan-template/entities/available-years.entity';
import { PublishOpPlanTemplateDto } from '@modules/op-plan-template/dto/publish-op-plan-template.dto';
import { ValidateOpPlanTemplatePublishDto } from '@modules/op-plan-template/dto/validate-op-plan-template-publish.dto';
import { PublishValidationResultEntity } from '@modules/op-plan-template/entities/publish-validation-result.entity';
import {
  FIRST_TEMPLATE_YEAR,
  PUBLISH_YEAR_HORIZON,
} from '@modules/op-plan-template/op-plan-template.constants';
import { buildDefaultTemplateBudget } from '@modules/op-plan-template/utils/default-template-budget.util';
import { buildTemplateAuditChanges } from '@modules/op-plan-template/utils/template-audit-diff.util';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { ESectionMoveDirection } from '@modules/op-plan-template/enums/section-move-direction.enum';
import {
  ETemplateItemType,
  SUBSIDIARY_COMPATIBLE_ITEM_TYPES,
} from '@modules/op-plan-template/enums/template-item-type.enum';
import {
  BudgetItem,
  KeyProcessesTableItem,
  ManpowerTableItem,
  OpPlanElementsItem,
  RisksMitigantsTableItem,
  TableItem,
  TemplateItem,
  WorkProgrammesItem,
} from '@modules/op-plan-template/types/template-item.type';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import { PaginationOutputEntity } from '@common/entities/pagination-output.entity';
import { OpPlanTemplate } from '@common/database/schemas/op-plan-template.schema';
import { User } from '@common/database/models/user.model';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import {
  TitleFormat,
  TitleSegment,
} from '@modules/op-plan-template/types/title-format.type';
import { RedisService, TemplateEditLock } from '@modules/redis/redis.service';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';

type StoredSection = Record<string, unknown>;

@Injectable()
export class OpPlanTemplateService {
  constructor(
    private readonly opPlanTemplateRepository: OpPlanTemplateRepository,
    private readonly redisService: RedisService,
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
    @Inject(forwardRef(() => OperationPlanService))
    private readonly operationPlanService: OperationPlanService,
  ) {}

  async findAll(
    dto: GetOpPlanTemplateListDto,
  ): Promise<PaginationOutputEntity<OpPlanTemplateEntity>> {
    const result = await this.opPlanTemplateRepository.findAll(dto);
    const ids = result.rows.map((row) => row.id);
    const locks = await this.redisService.getTemplateEditLocks(ids);
    const templateIdsWithOpPlans =
      await this.operationPlanService.getTemplateIdsWithOpPlans(ids);
    result.rows.forEach((row) => {
      row.editingUser = locks.get(row.id) ?? null;
      row.hasCreatedOpPlans = templateIdsWithOpPlans.has(row.id);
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

    const entity = this.toEntity(created);
    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logCreate({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: entity.id,
        entityName: entity.name,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        snapshot: { templateName: entity.name },
      });
    }
    return entity;
  }

  async findOne(id: string): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.getTemplateOrThrow(id);
    const entity = this.toDetailsEntity(doc);
    entity.editingUser = await this.redisService.getTemplateEditLock(id);
    entity.hasCreatedOpPlans =
      (await this.operationPlanService.countOpPlansByTemplateId(id)) > 0;
    return entity;
  }

  async update(
    id: string,
    dto: UpdateOpPlanTemplateDto,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const before = await this.assertEditableOrThrow(id, user);

    await this.validateUniqueName(dto.name, id);

    const sections = dto.sections as unknown as StoredSection[];
    if (sections.length === 0) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.AT_LEAST_ONE_SECTION_REQUIRED,
      );
    }
    this.applySubsidiaryVisibilityDefaults(sections);
    this.validateSectionsUnique(sections);
    this.validateTableLabels(sections);
    this.validateTableElement(sections);
    this.validateBudgetElement(sections);
    this.validateKeyProcessesElement(sections);
    this.validateOpPlanElementsElement(sections);
    this.validateManpowerTableElement(sections);
    this.validateRisksMitigantsTableElement(sections);
    this.validateWorkProgrammesElement(sections);
    this.validateAddFieldElement(sections);
    this.validateSubsidiaryVisibility(sections);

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

    const changes = buildTemplateAuditChanges(
      {
        name: before.name,
        opPlanTitleFormat: before.opPlanTitleFormat,
        sections: before.sections,
      },
      {
        name: updated!.name,
        opPlanTitleFormat: updated!.opPlanTitleFormat,
        sections: updated!.sections,
      },
    );
    const actorCtx = await this.auditActorContext.forUser(user);
    // Skip the audit entry for a no-op save (e.g. a dirty-but-immaterial
    // autosave) so the log isn't padded with empty "Updated" rows.
    if (actorCtx && changes.length) {
      this.auditLogService.logUpdate({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: entity.id,
        entityName: entity.name,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        changes,
        snapshot: { templateName: entity.name },
      });
    }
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
      visibleForSubsidiary: false,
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

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logDelete({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: id,
        entityName: doc.name,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        snapshot: { templateName: doc.name },
      });
    }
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

    const entity = this.toEntity(created);
    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logAction({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: entity.id,
        entityName: entity.name,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        actionType: EAuditAction.DUPLICATE,
        snapshot: {
          sourceTemplateName: source.name,
          status: source.status,
          createdTemplateName: entity.name,
        },
      });
    }
    return entity;
  }

  /**
   * The default Budget blueprint (values-less) the FE uses to seed a freshly
   * added Budget element. Not tied to any template — fresh uids each call.
   */
  getDefaultBudgetStructure(): DefaultBudgetStructureEntity {
    return { categories: buildDefaultTemplateBudget() };
  }

  /**
   * Years a template may be published for (AOP-567 AC 5.2): current + future
   * years within the offered window, floored at {@link FIRST_TEMPLATE_YEAR},
   * minus years that already have a published template.
   */
  async getAvailableYears(): Promise<AvailableYearsEntity> {
    const currentYear = new Date().getFullYear();
    const start = Math.max(currentYear, FIRST_TEMPLATE_YEAR);
    const end = currentYear + PUBLISH_YEAR_HORIZON;

    const publishedYears = new Set(
      await this.opPlanTemplateRepository.findPublishedYears(),
    );

    const years: number[] = [];
    for (let year = start; year <= end; year += 1) {
      if (!publishedYears.has(year)) {
        years.push(year);
      }
    }
    return { years };
  }

  /**
   * Publish an Unpublished template for a planning year (AOP-567). Validates
   * publishability (title format, mandatory elements, per-element publish
   * config) and year availability, then flips status → Published and stamps
   * the year. Publishing a template locks it against further edits (the
   * existing `TEMPLATE_IS_PUBLISHED` guard on the edit paths).
   */
  async publish(
    id: string,
    dto: PublishOpPlanTemplateDto,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.getTemplateOrThrow(id);
    await this.assertPublishable(id, doc, user, dto.year);

    const updated = await this.opPlanTemplateRepository.updateById(id, {
      status: EOpPlanTemplateStatus.PUBLISHED,
      year: dto.year,
      changedByUser: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });

    const detailsEntity = this.toDetailsEntity(updated!);
    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logAction({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: detailsEntity.id,
        entityName: detailsEntity.name,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        actionType: EAuditAction.PUBLISH,
        snapshot: { templateName: detailsEntity.name },
      });
    }
    return detailsEntity;
  }

  /**
   * Unpublish a Published template (AOP-6678): flips status → Unpublished and
   * clears the year, so it can be edited or deleted again and is no longer
   * available for OP-Plan creation. Blocked once ≥1 OP Plan has been created
   * from the template (the frozen-template rule) — such a template stays
   * frozen. Emits the OP_PLAN_TEMPLATE UNPUBLISH audit log.
   */
  async unpublish(
    id: string,
    user: User,
  ): Promise<OpPlanTemplateDetailsEntity> {
    const doc = await this.getTemplateOrThrow(id);

    if (doc.status !== EOpPlanTemplateStatus.PUBLISHED) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_PUBLISHED,
      );
    }

    const createdOpPlans =
      await this.operationPlanService.countOpPlansByTemplateId(id);
    if (createdOpPlans > 0) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_HAS_OP_PLANS,
      );
    }

    const updated = await this.opPlanTemplateRepository.updateById(id, {
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
      changedByUser: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });

    const detailsEntity = this.toDetailsEntity(updated!);
    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx) {
      this.auditLogService.logAction({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: detailsEntity.id,
        entityName: detailsEntity.name,
        actor: actorCtx.actor,
        actorRoles: actorCtx.actorRoles,
        actionType: EAuditAction.UNPUBLISH,
        snapshot: { templateName: detailsEntity.name },
      });
    }
    return detailsEntity;
  }

  /**
   * Dry-run of the publish gate (AOP-567): runs the exact same publishability
   * checks as {@link publish} — status, edit-lock, and template validation, plus
   * (only when a `year` is supplied) year availability — but **commits nothing**.
   * FE calls it without a year to gate the year-selection dialog, and with a year
   * to pre-check the chosen year before the final publish. Throws the identical
   * 4xx on any failure; resolves `{ valid: true }` when publishable.
   */
  async validateForPublish(
    id: string,
    dto: ValidateOpPlanTemplatePublishDto,
    user: User,
  ): Promise<PublishValidationResultEntity> {
    const doc = await this.getTemplateOrThrow(id);
    await this.assertPublishable(id, doc, user, dto.year);
    return { valid: true };
  }

  /**
   * The shared publish gate used by both {@link publish} and
   * {@link validateForPublish}: the template must be Unpublished, not locked by
   * another user, and pass publish-time validation. Year availability is only
   * checked when a `year` is provided (validate may run without one).
   */
  private async assertPublishable(
    id: string,
    doc: OpPlanTemplate,
    user: User,
    year?: number,
  ): Promise<void> {
    if (doc.status === EOpPlanTemplateStatus.PUBLISHED) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_ALREADY_PUBLISHED,
      );
    }

    // A publish is a mutation — don't let it run while another user edits.
    await this.assertNotLockedByAnother(id, user);

    const sections = (doc.sections as StoredSection[]) ?? [];
    this.validateTemplateForPublish(
      sections,
      doc.opPlanTitleFormat as unknown as TitleFormat | null,
    );

    if (year !== undefined && year !== null) {
      await this.assertYearAvailableForPublish(year, id);
    }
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

  /**
   * AOP-6736: normalize subsidiary-visibility flags before validation and
   * persistence. Absent flags default to false. The Work Programmes element
   * is always visible for Subsidiaries, so it — and the section containing
   * it — are silently forced to true (the FE renders both toggles as locked;
   * no error is raised). Mutates the loose section objects in place, like the
   * rest of the update pipeline.
   */
  private applySubsidiaryVisibilityDefaults(sections: StoredSection[]): void {
    for (const section of sections) {
      const items = (section.items as Record<string, unknown>[]) ?? [];
      let containsWorkProgrammes = false;
      for (const item of items) {
        if (item.type === ETemplateItemType.WORK_PROGRAMMES) {
          item.visibleForSubsidiary = true;
          containsWorkProgrammes = true;
        } else {
          item.visibleForSubsidiary =
            (item.visibleForSubsidiary as boolean) ?? false;
        }
      }
      section.visibleForSubsidiary = containsWorkProgrammes
        ? true
        : (section.visibleForSubsidiary as boolean) ?? false;
    }
  }

  /**
   * AOP-6736 save-time subsidiary-visibility rules, run after
   * {@link applySubsidiaryVisibilityDefaults} (so every flag is stamped and
   * the Work Programmes force has been applied), in pinned order:
   *  1. an incompatible element (OP Plan Elements / Manpower Table / Budget)
   *     must not be flagged visible (238),
   *  2. a visible section must not consist of incompatible elements only —
   *     its toggle is FE-locked to No (240),
   *  3. a visible section must keep at least one visible element (239); an
   *     empty visible section falls here too, not under 240.
   * An element flagged visible inside a hidden section is stored faithfully —
   * the section flag hides everything downstream, and preserving element
   * state lets the FE restore it when the section is re-enabled.
   */
  private validateSubsidiaryVisibility(sections: StoredSection[]): void {
    const allItems = sections.flatMap((section) =>
      this.getSectionItems(section),
    );
    const incompatibleVisible = allItems.some(
      (item) =>
        !SUBSIDIARY_COMPATIBLE_ITEM_TYPES.has(item.type) &&
        item.visibleForSubsidiary === true,
    );
    if (incompatibleVisible) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_INCOMPATIBLE_ELEMENT_VISIBLE,
      );
    }

    const visibleSections = sections.filter(
      (section) => section.visibleForSubsidiary === true,
    );

    const onlyIncompatible = visibleSections.some((section) => {
      const items = this.getSectionItems(section);
      return (
        items.length > 0 &&
        items.every((item) => !SUBSIDIARY_COMPATIBLE_ITEM_TYPES.has(item.type))
      );
    });
    if (onlyIncompatible) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_SECTION_ONLY_INCOMPATIBLE_ELEMENTS,
      );
    }

    const missingVisibleElement = visibleSections.some(
      (section) =>
        !this.getSectionItems(section).some(
          (item) => item.visibleForSubsidiary === true,
        ),
    );
    if (missingVisibleElement) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_SECTION_REQUIRES_VISIBLE_ELEMENT,
      );
    }
  }

  /** The category types a template budget may use (legacy Operating excluded). */
  private static readonly BUDGET_CATEGORY_KINDS: EBudgetCategoryKind[] = [
    EBudgetCategoryKind.REVENUE,
    EBudgetCategoryKind.EXPENDITURE,
    EBudgetCategoryKind.CAPITAL_EXPENDITURE,
  ];

  /** All budget elements across every section (there must be at most one). */
  private collectBudgetItems(sections: StoredSection[]): BudgetItem[] {
    return sections.flatMap((section) =>
      this.getSectionItems(section).filter(
        (item): item is BudgetItem => item.type === ETemplateItemType.BUDGET,
      ),
    );
  }

  private collectBudgetUids(budget: BudgetItem): string[] {
    const uids: string[] = [budget.uid];
    for (const category of budget.categories) {
      uids.push(category.uid);
      category.fields.forEach((field) => uids.push(field.uid));
      for (const group of category.groups) {
        uids.push(group.uid);
        group.fields.forEach((field) => uids.push(field.uid));
        for (const subGroup of group.groups) {
          uids.push(subGroup.uid);
          subGroup.fields.forEach((field) => uids.push(field.uid));
        }
      }
    }
    return uids;
  }

  /**
   * Hard budget-element invariants — enforced on every save:
   *  - at most one budget element across the whole template,
   *  - every category is a valid type (Revenue / Expenditure / Capital),
   *  - exactly one Capital Expenditure category (the fixed one),
   *  - `hiddenForEntityIds` only on Revenue categories,
   *  - unique uids across the element.
   * Categories are otherwise dynamic (any number of Revenue/Expenditure, in any
   * order). (Structural shape + nesting cap are enforced by the DTO.
   * Per-category/group content minimums are publish-time — see
   * {@link validateBudgetElementForPublish}.)
   */
  private validateBudgetElement(sections: StoredSection[]): void {
    const budgets = this.collectBudgetItems(sections);
    if (budgets.length === 0) {
      return;
    }
    if (budgets.length > 1) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_ALREADY_EXISTS,
      );
    }

    const [budget] = budgets;

    const allKindsValid = budget.categories.every((category) =>
      OpPlanTemplateService.BUDGET_CATEGORY_KINDS.includes(category.kind),
    );
    if (!allKindsValid) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_INVALID_CATEGORY_TYPE,
      );
    }

    const capitalCount = budget.categories.filter(
      (category) => category.kind === EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    ).length;
    if (capitalCount !== 1) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_REQUIRES_SINGLE_CAPITAL,
      );
    }

    const hiddenOnNonRevenue = budget.categories.some(
      (category) =>
        category.kind !== EBudgetCategoryKind.REVENUE &&
        (category.hiddenForEntityIds?.length ?? 0) > 0,
    );
    if (hiddenOnNonRevenue) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_HIDDEN_ONLY_ON_REVENUE,
      );
    }

    const uids = this.collectBudgetUids(budget);
    if (new Set(uids).size !== uids.length) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_DUPLICATE_UID,
      );
    }
  }

  /** All Key Processes Table elements across every section (at most one). */
  private collectKeyProcessesItems(
    sections: StoredSection[],
  ): KeyProcessesTableItem[] {
    return sections.flatMap((section) =>
      this.getSectionItems(section).filter(
        (item): item is KeyProcessesTableItem =>
          item.type === ETemplateItemType.KEY_PROCESSES,
      ),
    );
  }

  /**
   * Hard Key Processes Table invariants — enforced on every save:
   *  - at most one Key Processes Table across the whole template (singleton),
   *  - unique column uids within the element.
   * (Structural shape — 1..11 columns, non-empty labels, `required` pinned true
   * — is enforced by the DTO. The `mandatory` column flags are stored/returned
   * faithfully; column lock semantics are FE-driven.)
   */
  private validateKeyProcessesElement(sections: StoredSection[]): void {
    const items = this.collectKeyProcessesItems(sections);
    if (items.length === 0) {
      return;
    }
    if (items.length > 1) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.KEY_PROCESSES_TABLE_ALREADY_EXISTS,
      );
    }

    const [item] = items;
    const columnUids = item.columns.map((column) => column.uid);
    if (new Set(columnUids).size !== columnUids.length) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.KEY_PROCESSES_DUPLICATE_COLUMN_UID,
      );
    }
  }

  /** All OP Plan Elements elements across every section (at most one). */
  private collectOpPlanElementsItems(
    sections: StoredSection[],
  ): OpPlanElementsItem[] {
    return sections.flatMap((section) =>
      this.getSectionItems(section).filter(
        (item): item is OpPlanElementsItem =>
          item.type === ETemplateItemType.OP_PLAN_ELEMENTS,
      ),
    );
  }

  /**
   * Hard OP Plan Elements invariant — enforced on every save: at most one OP
   * Plan Elements element across the whole template (singleton). The element
   * carries no payload (the hierarchy is fixed in code), so there is nothing
   * else to validate here; `required` pinned true is DTO-enforced.
   */
  private validateOpPlanElementsElement(sections: StoredSection[]): void {
    const items = this.collectOpPlanElementsItems(sections);
    if (items.length > 1) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.OP_PLAN_ELEMENTS_ALREADY_EXISTS,
      );
    }
  }

  /** All Work Programmes elements across every section (at most one). */
  private collectWorkProgrammesItems(
    sections: StoredSection[],
  ): WorkProgrammesItem[] {
    return sections.flatMap((section) =>
      this.getSectionItems(section).filter(
        (item): item is WorkProgrammesItem =>
          item.type === ETemplateItemType.WORK_PROGRAMMES,
      ),
    );
  }

  /**
   * Hard Work Programmes invariant — enforced on every save: at most one Work
   * Programmes element across the whole template (singleton). The element
   * carries no payload (the work programme tables and their pillars/objectives
   * are fixed in code — AOP-6181), so there is nothing else to validate here;
   * `required` pinned true is DTO-enforced.
   */
  private validateWorkProgrammesElement(sections: StoredSection[]): void {
    const items = this.collectWorkProgrammesItems(sections);
    if (items.length > 1) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.WORK_PROGRAMMES_ALREADY_EXISTS,
      );
    }
  }

  /**
   * Hard "+ Add Field" invariant — enforced on every save: at most one Add
   * Field element *per section* (AOP-6768). Unlike the Work Programmes / Budget
   * / etc. singletons, multiple Add Field elements may exist across different
   * sections, so the count is scoped to each section rather than the template.
   */
  private validateAddFieldElement(sections: StoredSection[]): void {
    for (const section of sections) {
      const count = this.getSectionItems(section).filter(
        (item) => item.type === ETemplateItemType.ADD_FIELD,
      ).length;
      if (count > 1) {
        throw new ConflictException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.ADD_FIELD_ALREADY_EXISTS,
        );
      }
    }
  }

  /** All Manpower Table elements across every section (at most one). */
  private collectManpowerTableItems(
    sections: StoredSection[],
  ): ManpowerTableItem[] {
    return sections.flatMap((section) =>
      this.getSectionItems(section).filter(
        (item): item is ManpowerTableItem =>
          item.type === ETemplateItemType.MANPOWER_TABLE,
      ),
    );
  }

  /**
   * Hard Manpower Table invariants — enforced on every save:
   *  - at most one Manpower Table across the whole template (singleton),
   *  - unique column uids within the element.
   * (Structural shape — 1..11 columns, non-empty labels, `required` pinned true
   * — is enforced by the DTO. The `mandatory` column flags are stored/returned
   * faithfully; column lock semantics are FE-driven.)
   */
  private validateManpowerTableElement(sections: StoredSection[]): void {
    const items = this.collectManpowerTableItems(sections);
    if (items.length === 0) {
      return;
    }
    if (items.length > 1) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.MANPOWER_TABLE_ALREADY_EXISTS,
      );
    }

    const [item] = items;
    const columnUids = item.columns.map((column) => column.uid);
    if (new Set(columnUids).size !== columnUids.length) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.MANPOWER_TABLE_DUPLICATE_COLUMN_UID,
      );
    }
  }

  /** All Risks and Mitigants Table elements across every section (at most one). */
  private collectRisksMitigantsTableItems(
    sections: StoredSection[],
  ): RisksMitigantsTableItem[] {
    return sections.flatMap((section) =>
      this.getSectionItems(section).filter(
        (item): item is RisksMitigantsTableItem =>
          item.type === ETemplateItemType.RISKS_MITIGANTS_TABLE,
      ),
    );
  }

  /**
   * Hard Risks and Mitigants Table invariants — enforced on every save:
   *  - at most one Risks and Mitigants Table across the whole template
   *    (singleton),
   *  - unique column uids within the element.
   * (Structural shape — 2..11 columns, non-empty labels, boolean `required` —
   * is enforced by the DTO. `required` is admin-configurable, so it is not
   * pinned here. The `mandatory` column flags are stored/returned faithfully;
   * column lock semantics are FE-driven.)
   */
  private validateRisksMitigantsTableElement(sections: StoredSection[]): void {
    const items = this.collectRisksMitigantsTableItems(sections);
    if (items.length === 0) {
      return;
    }
    if (items.length > 1) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.RISKS_MITIGANTS_TABLE_ALREADY_EXISTS,
      );
    }

    const [item] = items;
    const columnUids = item.columns.map((column) => column.uid);
    if (new Set(columnUids).size !== columnUids.length) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.RISKS_MITIGANTS_TABLE_DUPLICATE_COLUMN_UID,
      );
    }
  }

  /**
   * Publish-time content minimums (AC): each category must have ≥1 field or
   * group; each group ≥1 field or sub-group; each sub-group ≥1 field. Exposed
   * for the (future) publish flow to call — there is no publish endpoint yet.
   */
  validateBudgetElementForPublish(sections: StoredSection[]): void {
    const [budget] = this.collectBudgetItems(sections);
    if (!budget) {
      return;
    }
    for (const category of budget.categories) {
      if (category.fields.length === 0 && category.groups.length === 0) {
        throw new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_CATEGORY_REQUIRES_CONTENT,
        );
      }
      for (const group of category.groups) {
        if (group.fields.length === 0 && group.groups.length === 0) {
          throw new BadRequestException(
            OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_GROUP_REQUIRES_CONTENT,
          );
        }
        for (const subGroup of group.groups) {
          if (subGroup.fields.length === 0) {
            throw new BadRequestException(
              OP_PLAN_TEMPLATE_ERROR_VOCABULARY.BUDGET_GROUP_REQUIRES_CONTENT,
            );
          }
        }
      }
    }
  }

  /**
   * The mandatory elements a template must contain to be published (AOP-567
   * AC 2.3). Data-driven so a new mandatory element is a one-line addition.
   */
  private static readonly REQUIRED_TEMPLATE_ELEMENTS: ETemplateItemType[] = [
    ETemplateItemType.OP_PLAN_ELEMENTS,
    ETemplateItemType.BUDGET,
    ETemplateItemType.KEY_PROCESSES,
    ETemplateItemType.MANPOWER_TABLE,
    ETemplateItemType.WORK_PROGRAMMES,
  ];

  /** Human-readable names for the missing-elements error payload. */
  private static readonly ELEMENT_LABELS: Partial<
    Record<ETemplateItemType, string>
  > = {
    [ETemplateItemType.OP_PLAN_ELEMENTS]: 'OP Plan Elements',
    [ETemplateItemType.BUDGET]: 'Budget',
    [ETemplateItemType.KEY_PROCESSES]: 'Key Processes Table',
    [ETemplateItemType.MANPOWER_TABLE]: 'Manpower Table',
    [ETemplateItemType.WORK_PROGRAMMES]: 'Work Programmes',
  };

  /**
   * Publish-time template validation (AOP-567 AC 2). Throws on the first
   * failure:
   *  - 2.1 the OP Plan Name Format must be non-empty,
   *  - 2.3 every mandatory element must be present (payload lists the missing),
   *  - 2.2 per-element publish config complete (Budget content minimums today;
   *    column labels etc. are already enforced at save time).
   */
  private validateTemplateForPublish(
    sections: StoredSection[],
    opPlanTitleFormat: TitleFormat | null,
  ): void {
    const titleFormat = opPlanTitleFormat ?? [];
    if (!Array.isArray(titleFormat) || titleFormat.length === 0) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_TITLE_FORMAT_REQUIRED,
      );
    }

    const presentTypes = new Set(
      sections.flatMap((section) =>
        this.getSectionItems(section).map((item) => item.type),
      ),
    );
    const missing = OpPlanTemplateService.REQUIRED_TEMPLATE_ELEMENTS.filter(
      (type) => !presentTypes.has(type),
    );
    if (missing.length > 0) {
      const names = missing.map(
        (type) => OpPlanTemplateService.ELEMENT_LABELS[type] ?? type,
      );
      const vocab =
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_MISSING_MANDATORY_ELEMENTS;
      throw new BadRequestException({
        error_code: vocab.error_code,
        message: vocab.message.replace('{elements}', names.join(', ')),
        missingElements: names,
      });
    }

    // Per-element publish-config minimums. Budget has publish-time content
    // rules; other elements' required config (column labels, etc.) is already
    // enforced at save time by their DTOs, and Work Programmes carries no
    // config. New elements with publish-time config plug their validator here.
    this.validateBudgetElementForPublish(sections);
  }

  /**
   * A year is publishable when it's within the offered window (current year..
   * +horizon, floored at {@link FIRST_TEMPLATE_YEAR}) and not already claimed
   * by another published template.
   */
  private async assertYearAvailableForPublish(
    year: number,
    excludeId: string,
  ): Promise<void> {
    const currentYear = new Date().getFullYear();
    const minYear = Math.max(currentYear, FIRST_TEMPLATE_YEAR);
    const maxYear = currentYear + PUBLISH_YEAR_HORIZON;
    if (year < minYear || year > maxYear) {
      throw new BadRequestException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_YEAR_INVALID,
      );
    }

    const taken = await this.opPlanTemplateRepository.existsPublishedByYear(
      year,
      excludeId,
    );
    if (taken) {
      throw new ConflictException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_YEAR_ALREADY_PUBLISHED,
      );
    }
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

  /** All Table elements across every section (a template may hold many). */
  private collectTableItems(sections: StoredSection[]): TableItem[] {
    return sections.flatMap((section) =>
      this.getSectionItems(section).filter(
        (item): item is TableItem => item.type === ETemplateItemType.TABLE,
      ),
    );
  }

  /**
   * Hard Table invariant — enforced on every save: unique column uids within
   * each Table element. (Structural shape — 1..11 columns — is DTO-enforced,
   * and labels by {@link validateTableLabels}.) The Table element is not a
   * singleton, so every element is checked independently; column uids are
   * scoped per table and may repeat across different tables.
   */
  private validateTableElement(sections: StoredSection[]): void {
    for (const item of this.collectTableItems(sections)) {
      const columnUids = item.columns.map((column) => column.uid);
      if (new Set(columnUids).size !== columnUids.length) {
        throw new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TABLE_DUPLICATE_COLUMN_UID,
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
      // Populated from the OP-plan count by the calling method; false until then.
      hasCreatedOpPlans: false,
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
      // Docs written before AOP-6736 carry no flag — read as false until the
      // backfill DCR stamps them.
      visibleForSubsidiary: (section.visibleForSubsidiary as boolean) ?? false,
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
    // a Text Area or Budget element between two subsections does not consume a
    // number.
    let subsectionCount = 0;

    return this.sortItemsByOrder(knownItems).map((item, index) => {
      const base = {
        uid: item.uid,
        order: item.order ?? index + 1,
        // `label`/`required` are absent on the Add Field element (AOP-6768);
        // the `in` guards keep this shared base compiling across the union
        // while preserving the prior `?? default` behaviour for every element
        // that does carry them.
        label: 'label' in item ? item.label ?? '' : '',
        required: 'required' in item ? item.required ?? false : false,
        visibleForSubsidiary: item.visibleForSubsidiary ?? false,
      };

      switch (item.type) {
        case ETemplateItemType.TEXT_AREA:
          return {
            ...base,
            type: item.type,
            predefinedText: item.predefinedText ?? [],
          };
        case ETemplateItemType.TABLE:
          // Tables are never numbered — they do not consume a subsection
          // serial number.
          return {
            ...base,
            type: item.type,
            columns: item.columns ?? [],
          };
        case ETemplateItemType.BUDGET:
          return {
            ...base,
            type: item.type,
            required: true,
            // Incompatible with Subsidiary OP Plans (AOP-6736).
            visibleForSubsidiary: false,
            categories: item.categories,
          };
        case ETemplateItemType.KEY_PROCESSES:
          // Like tables, the Key Processes Table is never numbered; it is
          // always mandatory, so `required` is forced true.
          return {
            ...base,
            type: item.type,
            required: true,
            columns: item.columns ?? [],
          };
        case ETemplateItemType.OP_PLAN_ELEMENTS:
          // Never numbered and always mandatory; carries no payload — the
          // hierarchy is fixed in code, so only placement metadata is stored.
          return {
            ...base,
            type: item.type,
            required: true,
            // Incompatible with Subsidiary OP Plans (AOP-6736).
            visibleForSubsidiary: false,
          };
        case ETemplateItemType.WORK_PROGRAMMES:
          // Never numbered and always mandatory; carries no payload — the work
          // programme tables are fixed in code (AOP-6181), so only placement
          // metadata is stored.
          return {
            ...base,
            type: item.type,
            required: true,
            // Subsidiaries always have access to Work Programmes (AOP-6736).
            visibleForSubsidiary: true,
          };
        case ETemplateItemType.MANPOWER_TABLE:
          // Like tables, the Manpower Table is never numbered; it is always
          // mandatory, so `required` is forced true.
          return {
            ...base,
            type: item.type,
            required: true,
            // Incompatible with Subsidiary OP Plans (AOP-6736).
            visibleForSubsidiary: false,
            columns: item.columns ?? [],
          };
        case ETemplateItemType.RISKS_MITIGANTS_TABLE:
          // Never numbered. Unlike Manpower/Key Processes, the optional/
          // mandatory state is admin-configurable, so `required` rides through
          // from `base` (not forced true).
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
        case ETemplateItemType.ADD_FIELD:
          // Carries no configuration — never numbered, no label/required.
          return {
            uid: base.uid,
            order: base.order,
            type: item.type,
            visibleForSubsidiary: base.visibleForSubsidiary,
          };
      }
    });
  }
}
