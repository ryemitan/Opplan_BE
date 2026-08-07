import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { WorkEntityRepository } from './repositories/work-entity.repository';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';
import { User } from '@common/database/models/user.model';
import { Sequelize } from 'sequelize-typescript';
import { Transaction } from 'sequelize';
import { WORK_ENTITY_ERROR_VOCABULARY } from '@common/error-vocabularies/work-entity.error.vocabulary';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { WorkEntityEntity } from './entities/work-entity.entity';
import { UpdateWorkEntityDto } from './dto/update-work-entity.dto';
import { DepartmentRepository } from '@modules/department/department.repository';
import { DivisionRepository } from '@modules/division/division.repository';
import {
  TOpRef,
  toWorkEntityNode,
  TPermissionScope,
  TWorkEntityNode,
} from './interfaces/work-entity-service.interface';
import {
  IWorkEntityRowBase,
  TWorkEntityFullRow,
  TWorkEntityMinimalRow,
} from './interfaces/work-entity-repository.interface';
import {
  EWorkEntityResponsibleKind,
  EWorkEntityTypeId,
} from '@common/enums/work-entity.enum';
import { WorkEntityToOperationPlansRepository } from './repositories/work-entity-to-operation-plans-repository';
import { OperationPlanComponentService } from '@modules/operation-plan-components/operation-plan-component.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { GetByTypeDto } from './dto/get-work-entities.dto';
import { PaginationDto } from '@common/validation/common.dto';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { GetAllWorkEntitiesDto } from './dto/get-all-work-entities-dto';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { FileService } from '@modules/file/file.service';
import { ENodeEnv } from '@common/enums/node-env.enum';
import * as path from 'path';
import { createReadStream } from 'fs';
import {
  TProcessUploadWorkEntityResult,
  WORK_ENTITY_IMPORT_HEADERS,
} from '@common/types/work-entity.types';
import { UploadWorkEntitiesContextDto } from './dto/upload-work-entities-context.dto';
import { UploadWorkEntitiesViaCsvDto } from './dto/upload-work-entities.dto';
import { parseSpreadsheetToRows } from '@common/helpers/import-files-validation';
import { ClassConstructor } from 'class-transformer';
import {
  buildErrorCsv,
  isEmptyRow,
  validateRows,
} from '@common/helpers/csv-validation';
import {
  buildWorkEntitiesInsertTasks,
  makeRowKey,
  pickMessage,
  validateHeader,
  validateWorkEntityRowHierarchy,
} from './utils/import-validation';
import { WORK_ENTITY_TYPE_LABELS } from './utils/work-entity-substring-search.util';
import { ClusterRepository } from '@modules/cluster/repositories/cluster.repository';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { normalizeMultiValueNameList } from '@modules/audit-log/helpers/audit-log-snapshot-diff.helper';

@Injectable()
export class WorkEntityService {
  constructor(
    private readonly sequelize: Sequelize,
    private workEntityRepository: WorkEntityRepository,
    private readonly departmentRepository: DepartmentRepository,
    private readonly divisionRepository: DivisionRepository,
    private readonly clusterRepository: ClusterRepository,
    private readonly workEntityToOperationPlansRepository: WorkEntityToOperationPlansRepository,
    private readonly operationPlanComponentService: OperationPlanComponentService,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly appConfigService: AppConfigService,
    private readonly fileService: FileService,
    private logger: AppLogger,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  private workEntityTypeLabel(typeId: EWorkEntityTypeId): string {
    // Single source of truth shared with pageSearch's type-label matching, so a
    // label rename can't silently desync display from search.
    return WORK_ENTITY_TYPE_LABELS[typeId] ?? 'Work entity';
  }

  private async resolveLinkedParentLabel(
    parentId?: number | null,
  ): Promise<string | null> {
    if (!parentId) {
      return null;
    }
    const parent = await this.workEntityRepository.getMeta(parentId);
    if (!parent) {
      return null;
    }
    return `${this.workEntityTypeLabel(parent.typeId)}: ${parent.name}`;
  }

  private async buildWorkEntityAuditSnapshotExtras(
    node: IWorkEntityRowBase & { parentId?: number | null },
  ): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    const parentId = node.parentId ?? null;
    if (parentId) {
      const parent = await this.workEntityRepository.getMeta(parentId);
      if (parent) {
        const parentType = this.workEntityTypeLabel(parent.typeId);
        out.parentWorkEntityType = parentType;
        out.parentWorkEntityName = parent.name;
        out.linkedParentLabel = `${parentType}: ${parent.name}`;
      }
    }
    if (
      node.typeId === EWorkEntityTypeId.KEY_ACTIVITY ||
      node.typeId === EWorkEntityTypeId.PROJECT
    ) {
      if (node.responsibleDivisionId) {
        const div = await this.divisionRepository.findOne(
          node.responsibleDivisionId,
        );
        if (div?.shortName) {
          out.responsibleKind = EWorkEntityResponsibleKind.DIVISION;
          out.responsibleEntityShortName = div.shortName;
        }
      } else if (node.responsibleDepartmentId) {
        const dep = await this.departmentRepository.findOne(
          node.responsibleDepartmentId,
        );
        if (dep?.shortName) {
          out.responsibleKind = EWorkEntityResponsibleKind.DEPARTMENT;
          out.responsibleEntityShortName = dep.shortName;
        }
      }
    }
    return out;
  }

  private workEntityAuditType(typeId: number): EAuditEntity {
    switch (typeId) {
      case EWorkEntityTypeId.INITIATIVE:
        return EAuditEntity.INITIATIVE;
      case EWorkEntityTypeId.PROGRAMME:
        return EAuditEntity.PROGRAMME;
      case EWorkEntityTypeId.PROJECT:
        return EAuditEntity.PROJECT;
      case EWorkEntityTypeId.KEY_ACTIVITY:
        return EAuditEntity.KEY_ACTIVITY;
      default:
        return EAuditEntity.INITIATIVE;
    }
  }

  private workEntityAuditMetadata(node: {
    responsibleDivision?: { id?: number } | null;
    responsibleDepartment?: { id?: number } | null;
    responsibleDivisionId?: number | null;
    responsibleDepartmentId?: number | null;
  }) {
    const divisionId =
      node?.responsibleDivision?.id ?? node?.responsibleDivisionId ?? undefined;
    const departmentId =
      node?.responsibleDepartment?.id ??
      node?.responsibleDepartmentId ??
      undefined;

    return {
      ...(divisionId ? { divisionId } : {}),
      ...(departmentId ? { departmentId } : {}),
    };
  }

  async create(dto: CreateWorkEntityDto, user: User): Promise<any> {
    if (this.isStandardUserOnly(user)) {
      if (!dto.operationPlanId) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ACCESS_FORBIDDEN,
        );
      }
      const { entityId, entityType } =
        await this.operationPlanRepository.getOPEntityIdAndType(
          dto.operationPlanId,
        );
      if (!entityId || !entityType) {
        throw new NotFoundException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ACCESS_FORBIDDEN,
        );
      }
      // @TODO: Check user permission (update OP) here to enhance security
      // maybe fetch sse session token and validate against it
    }

    const createdNode = await this.sequelize.transaction(async (tx) => {
      const parentId = dto.parentId || null;
      const permissions = await this.getPermissions(
        user,
        false,
        tx,
        this.isStandardUserOnly(user) && dto.operationPlanId
          ? { operationPlanId: dto.operationPlanId }
          : undefined,
      );
      return await this.createNodeRecursive(
        dto,
        parentId,
        user,
        tx,
        permissions,
      );
    });

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx && createdNode) {
      const snapshotExtras =
        await this.buildWorkEntityAuditSnapshotExtras(createdNode);
      this.auditLogService.logCreate({
        entityType: this.workEntityAuditType(createdNode.typeId),
        entityId: createdNode.id,
        entityName: createdNode.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.workEntityAuditMetadata(createdNode),
        snapshot: {
          typeId: createdNode.typeId,
          name: createdNode.name,
          parentId: createdNode.parentId,
          ...snapshotExtras,
        },
      });
    }

    return createdNode;
  }

  private async createNodeRecursive(
    dto: CreateWorkEntityDto,
    parentId: number | null,
    user: User,
    tx: Transaction,
    permissions: TPermissionScope,
  ): Promise<TWorkEntityNode> {
    // Children must not carry parentId
    if (dto.children?.some((c) => c.parentId !== undefined)) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
      );
    }

    // Attach existing child validation
    if (dto.existingId != null) {
      // Validation Rules: Children must not specify parentId; parent is implied.
      if (parentId == null) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
        );
      }
      const meta = await this.workEntityRepository.getMeta(dto.existingId, tx);
      if (!meta) {
        throw new NotFoundException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
        );
      }
      // Validate user permissions
      const childEntity = await this.workEntityRepository.getRowWithParent(
        dto.existingId,
        tx,
      );
      this.validatePermissions(permissions, childEntity);

      // Validation Rules:
      // Only existing KEY-ACTIVITY can be attached.
      // Existing KEY-ACTIVITY must be a standalone root.
      // Existing KEY-ACTIVITY cannot have children.
      if (
        meta.typeId !== 4 ||
        meta.depth !== 1 ||
        (await this.workEntityRepository.hasChildren(dto.existingId, tx))
      ) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
        );
      }

      const parentMeta = await this.workEntityRepository.getMeta(parentId, tx);
      if (!parentMeta) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
        );
      }
      this.validateParentChild(parentMeta.typeId, meta.typeId);
      this.compareNames(
        meta.name,
        meta.typeId,
        parentMeta.name,
        parentMeta.typeId,
      );
      await this.validateUniqueName(
        childEntity.typeId,
        childEntity.name,
        childEntity.responsibleDivisionId ?? null,
        childEntity.responsibleDepartmentId ?? null,
        tx,
        parentMeta.id,
        dto.existingId,
      );

      const row = await this.workEntityRepository.attachChild(
        dto.existingId,
        parentId,
        tx,
      );
      const createdNode = toWorkEntityNode({ ...row, parentId });
      return createdNode;
    }

    if (!dto.typeId || !dto.name) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_PAYLOAD,
      );
    }

    await this.validateResponsible(
      user,
      dto.typeId,
      dto.responsibleDivisionId,
      dto.responsibleDepartmentId,
      tx,
    );
    await this.validateUniqueName(
      dto.typeId,
      dto.name,
      dto.responsibleDivisionId ?? null,
      dto.responsibleDepartmentId ?? null,
      tx,
      parentId ?? null,
    );

    /// validate user permissions
    this.validatePermissions(permissions, { ...dto } as any);

    if (parentId == null) {
      // Validation Rule: Only INITIATIVE or KEY-ACTIVITY can be created as root.
      if (![1, 4].includes(dto.typeId)) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
        );
      }
    } else {
      const parentEntity = await this.workEntityRepository.getRowWithParent(
        parentId,
        tx,
      );
      if (!parentEntity) {
        throw new NotFoundException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
        );
      }

      this.validateParentChild(parentEntity.typeId, dto.typeId);
      this.compareNames(
        dto.name,
        dto.typeId,
        parentEntity.name,
        parentEntity.typeId,
      );
      this.validatePermissions(permissions, parentEntity);
    }

    const row = await this.workEntityRepository.insertNode(
      dto.typeId,
      dto.name,
      parentId,
      dto.responsibleDivisionId || null,
      dto.responsibleDepartmentId || null,
      tx,
    );
    const createdNode = toWorkEntityNode({ ...row, parentId });

    // Recurse for children
    if (dto.children?.length) {
      createdNode.children = [];
      for (const child of dto.children) {
        const childNode = await this.createNodeRecursive(
          child,
          createdNode.id,
          user,
          tx,
          permissions,
        );
        createdNode.children.push(childNode);
      }
    }
    return createdNode as TWorkEntityNode;
  }

  private isStandardUserOnly(user: User): boolean {
    const elevated: ERole[] = [
      ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
      ERole.DEPARTMENT_ADMINISTRATOR,
      ERole.MANAGING_DIRECTOR,
      ERole.DIVISION_ADMINISTRATOR,
      ERole.EXECUTIVE,
      ERole.DELEGATED_AUTHORITY,
      ERole.PERSONAL_ASSISTANT,
      ERole.PLATFORM_ADMINISTRATOR,
    ];
    const roles = user.roles.map((r) => r.role);
    return (
      roles.includes(ERole.STANDARD_USER) &&
      !roles.some((r) => elevated.includes(r))
    );
  }

  private validateParentChild(
    parentTypeId: number | null,
    childTypeId: number,
  ) {
    // Validation Rules:
    // PROGRAMME must have INITIATIVE as parent.
    // PROJECT must have INITIATIVE or PROGRAMME as parent.
    // KEY-ACTIVITY parent must be INITIATIVE/PROGRAMME/PROJECT.
    // INITIATIVE cannot be a child.
    if (
      (childTypeId === 1 && parentTypeId != null) ||
      (childTypeId === 2 && parentTypeId !== 1) ||
      (childTypeId === 3 && ![1, 2].includes(parentTypeId)) ||
      (childTypeId === 4 &&
        parentTypeId != null &&
        ![1, 2, 3].includes(parentTypeId))
    ) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
      );
    }
  }

  private async validateResponsible(
    user: User,
    typeId: number,
    responsibleDivisionId: number | null,
    responsibleDepartmentId: number | null,
    tx: Transaction,
  ) {
    const hasDiv = !!responsibleDivisionId;
    const hasDep = !!responsibleDepartmentId;

    if (typeId === 4 || typeId === 3) {
      if (hasDiv === hasDep) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.WRONG_RESPONSIBLE,
        );
      }
    } else {
      if (hasDiv || hasDep) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.WRONG_RESPONSIBLE,
        );
      }
    }
    // @TODO: Validate the permissions to add dep/div to responsible + existence of responsible entities. Make async.
    // const { validDivisions, validDepartments } = await this.getPermissions(user, tx);
  }

  async getTree(
    dto: GetAllWorkEntitiesDto,
    user: User,
    rootId?: number,
  ): Promise<IPaginationOutput<WorkEntityEntity>> {
    const rows = await this.workEntityRepository.findAllFlat(rootId);
    const permissions = await this.getPermissions(user, true);

    const { roots, byId, effVisible } = this.buildPermittedTree(
      rows,
      permissions,
      dto.showStandaloneKeyActivities,
    );

    // filter by responsible
    const hasRespFilter =
      (dto.responsibleDepartments?.length ?? 0) > 0 ||
      (dto.responsibleDivisions?.length ?? 0) > 0;
    const matchFilter = (node: WorkEntityEntity): boolean => {
      const isRespType = node.typeId === 3 || node.typeId === 4;
      const divOk =
        (dto.responsibleDivisions?.length ?? 0) > 0 &&
        node.responsibleDivision?.id != null &&
        dto.responsibleDivisions!.includes(node.responsibleDivision.id);
      const depOk =
        (dto.responsibleDepartments?.length ?? 0) > 0 &&
        node.responsibleDepartment?.id != null &&
        dto.responsibleDepartments!.includes(node.responsibleDepartment.id);
      const selfOk = isRespType && (divOk || depOk);

      if (selfOk) return true;
      if (!node.children?.length) return false;
      for (const c of node.children) {
        if (matchFilter(c)) return true;
      }
      return false;
    };

    const filteredRoots = hasRespFilter ? roots.filter(matchFilter) : roots;

    // AOP-6891: the OP Plan Elements page uses `pageSearch` — regular
    // case-insensitive substring on name / type label / responsible short name
    // (per AC, no fuzzy). The pre-existing `search` keeps its fuzzy/typo-tolerant
    // name match unchanged (a separate, dormant param — not the page). If both
    // are sent, pageSearch wins. Either way the ids are filtered through `byId`
    // so only permitted rows survive; pruneWorkEntityForest keeps each match's
    // ancestor chain.
    const pageSearchTerm = dto.pageSearch?.trim();
    const fuzzySearchTerm = dto.search?.trim();
    let permittedMatchIds: Set<number> | null = null;
    if (pageSearchTerm) {
      const ids = await this.workEntityRepository.findIdsMatchingSubstring(
        pageSearchTerm,
        rootId,
      );
      permittedMatchIds = new Set(ids.filter((id) => byId.has(id)));
    } else if (fuzzySearchTerm) {
      const ids = await this.workEntityRepository.findIdsMatchingNameFuzzy(
        fuzzySearchTerm,
        rootId,
      );
      permittedMatchIds = new Set(ids.filter((id) => byId.has(id)));
    }

    const { page, limit } = dto;
    const offset = (page - 1) * limit;

    if (rootId == null) {
      const treeRoots =
        permittedMatchIds != null
          ? this.pruneWorkEntityForest(filteredRoots, permittedMatchIds)
          : filteredRoots;
      const pageSlice = treeRoots.slice(offset, offset + limit);
      return { count: treeRoots.length, rows: pageSlice };
    }

    if (!effVisible.get(rootId)) {
      throw new NotFoundException(
        WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
      );
    }

    const rootNode = byId.get(rootId);
    if (!rootNode) {
      throw new NotFoundException(
        WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
      );
    }

    if (permittedMatchIds != null) {
      const pruned = this.pruneWorkEntityNode(rootNode, permittedMatchIds);
      if (!pruned) {
        return {
          count: 0,
          rows: [{ ...rootNode, children: [] }],
        };
      }
      const totalChildren = pruned.children.length;
      const pagedChildren = pruned.children.slice(offset, offset + limit);
      return {
        count: totalChildren,
        rows: [{ ...pruned, children: pagedChildren }],
      };
    }

    const totalChildren = rootNode.children.length;
    const pagedChildren = rootNode.children.slice(offset, offset + limit);
    return {
      count: totalChildren,
      rows: [{ ...rootNode, children: pagedChildren }],
    };
  }

  private pruneWorkEntityForest(
    roots: WorkEntityEntity[],
    matchIds: Set<number>,
  ): WorkEntityEntity[] {
    return roots
      .map((r) => this.pruneWorkEntityNode(r, matchIds))
      .filter((n): n is WorkEntityEntity => n !== null);
  }

  private pruneWorkEntityNode(
    node: WorkEntityEntity,
    matchIds: Set<number>,
  ): WorkEntityEntity | null {
    // A matched node includes its whole subtree (parent-match keeps all
    // children). A non-matched node is kept only if a descendant matched,
    // trimmed to the branches leading to the match (child-match → ancestor
    // chain, per AC-7.1).
    if (matchIds.has(node.id)) {
      return node;
    }
    const prunedChildren = (node.children ?? [])
      .map((c) => this.pruneWorkEntityNode(c, matchIds))
      .filter((n): n is WorkEntityEntity => n !== null);
    if (prunedChildren.length > 0) {
      return { ...node, children: prunedChildren };
    }
    return null;
  }

  private buildPermittedTree(
    rows: TWorkEntityFullRow[],
    permissions: TPermissionScope,
    showStandaloneKeyActivities?: boolean,
  ): {
    roots: WorkEntityEntity[];
    byId: Map<number, WorkEntityEntity>;
    effVisible: Map<number, boolean>;
  } {
    const byIdRow = new Map<number, TWorkEntityFullRow>();
    const selfVisible = new Map<number, boolean>();
    for (const r of rows) {
      byIdRow.set(r.id, r);
      selfVisible.set(r.id, this.canSeeRow(r, permissions));
    }

    // Effective (ancestor-gated) visibility with memoization
    const effVisible = new Map<number, boolean>();
    const compute = (id: number): boolean => {
      if (effVisible.has(id)) return effVisible.get(id)!;
      const r = byIdRow.get(id)!;
      if (!selfVisible.get(id)) {
        effVisible.set(id, false);
        return false;
      }
      if (r.parentId == null) {
        effVisible.set(id, true);
        return true;
      }
      const ok = compute(r.parentId);
      effVisible.set(id, ok);
      return ok;
    };
    for (const r of rows) compute(r.id);

    // Create nodes only for effectively visible rows
    const byId = new Map<number, WorkEntityEntity>();
    for (const r of rows) {
      const rowVisible = effVisible.get(r.id);
      if (!rowVisible) continue;

      const parentVisible =
        r.parentId != null ? effVisible.get(r.parentId) : null;

      if (showStandaloneKeyActivities === true) {
        // include only orphaned or standalone key activities
        const include =
          r.type === 'KEY-ACTIVITY' &&
          (r.parentId === null || parentVisible === false);
        if (!include) continue;
      } else if (showStandaloneKeyActivities === false) {
        // exclude all key activities without visible parent
        const exclude =
          r.type === 'KEY-ACTIVITY' &&
          (r.parentId === null || parentVisible === false);
        if (exclude) continue;
      }

      byId.set(r.id, {
        id: r.id,
        name: r.name,
        typeId: r.typeId,
        type: r.type,
        responsibleDepartment: r.responsibleDepartment ?? null,
        responsibleDivision: r.responsibleDivision ?? null,
        children: [],
        createdAt: r.createdAt,
      });
    }

    // build tree
    const roots: WorkEntityEntity[] = [];
    for (const r of rows) {
      if (!byId.has(r.id)) continue;

      const node = byId.get(r.id)!;
      const p = r.parentId ?? null;

      if (p === null || !byId.has(p)) {
        roots.push(node);
      } else {
        const parentNode = byId.get(p);
        if (parentNode) parentNode.children.push(node);
      }
    }

    // sorting
    const typePriority: Record<string, number> = {
      INITIATIVE: 1,
      PROGRAMME: 2,
      PROJECT: 3,
      'KEY-ACTIVITY': 4,
    };

    const sortRecursively = (nodes: WorkEntityEntity[]) => {
      nodes.sort((a, b) => {
        const typeDiff =
          (typePriority[a.type] ?? 99) - (typePriority[b.type] ?? 99);
        if (typeDiff !== 0) return typeDiff;
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });

      for (const node of nodes) {
        if (node.children?.length) {
          sortRecursively(node.children);
        }
      }
    };

    sortRecursively(roots);
    return { roots, byId, effVisible };
  }

  private canSeeRow(
    row: TWorkEntityFullRow,
    permissions: TPermissionScope,
  ): boolean {
    if (permissions.all) return true;
    if (row.typeId === 1 || row.typeId === 2) return true;
    const divId = row.responsibleDivision?.id ?? null;
    const depId = row.responsibleDepartment?.id ?? null;
    return (
      (divId != null && permissions.divisions.has(divId)) ||
      (depId != null && permissions.departments.has(depId))
    );
  }

  async update(
    id: number,
    dto: UpdateWorkEntityDto,
    user: User,
  ): Promise<TWorkEntityNode> {
    const { node, opIdsForRename, before, beforeChildrenNames } =
      await this.sequelize.transaction(async (tx) => {
        const current = await this.workEntityRepository.getRowWithParent(
          id,
          tx,
        );
        if (!current) {
          throw new NotFoundException(
            WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
          );
        }
        await this.workEntityRepository.lockNode(id, tx);
        // Capture direct children before any mutation so add/remove linkage is
        // reflected in the audit changes (attach/detach does not change the
        // edited node's own scalar fields).
        const beforeChildren =
          await this.workEntityRepository.getDirectChildren(id, tx);
        /// validate user permissions
        const permissions = await this.getPermissions(user, false, tx);
        this.validatePermissions(permissions, current);

        const entityType = current.typeId;
        const isAssignedToOP = await this.checkIsWorkEntityAssignedToOP(id, tx);

        const nameChanged = dto.name != null && dto.name !== current.name;
        const respChanged =
          dto.responsibleDivisionId != current.responsibleDivisionId ||
          dto.responsibleDepartmentId != current.responsibleDepartmentId;
        if (respChanged && isAssignedToOP) {
          throw new BadRequestException(
            WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ATTACHED_TO_OP,
          );
        }
        if (respChanged) {
          await this.validateResponsible(
            user,
            entityType,
            dto.responsibleDivisionId ?? null,
            dto.responsibleDepartmentId ?? null,
            tx,
          );
          this.validatePermissions(permissions, {
            ...dto,
            typeId: entityType,
          } as any);
        }

        if (nameChanged || respChanged) {
          await this.validateUniqueName(
            entityType,
            dto.name,
            dto.responsibleDivisionId ?? null,
            dto.responsibleDepartmentId ?? null,
            tx,
            dto.parentId || current.parentId || null,
          );
          await this.workEntityRepository.update(
            {
              id,
              name: nameChanged ? dto.name : undefined,
              responsibleDivisionId: respChanged
                ? dto.responsibleDivisionId
                : undefined,
              responsibleDepartmentId: respChanged
                ? dto.responsibleDepartmentId
                : undefined,
            },
            tx,
          );
        }

        if (dto.parentId !== undefined && dto.parentId !== current.parentId) {
          if (dto.parentId !== null) {
            const newParent = await this.workEntityRepository.getRowWithParent(
              dto.parentId,
              tx,
            );
            if (!newParent) {
              throw new NotFoundException(
                WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
              );
            }
            const newParentTypeId = newParent.typeId;
            this.validateParentChild(newParentTypeId, entityType);
            this.compareNames(
              dto.name || current.name,
              current.typeId,
              newParent.name,
              newParentTypeId,
            );
            // validate unique name here too
            await this.validateUniqueName(
              current.typeId,
              dto.name || current.name,
              dto.responsibleDivisionId ??
                current.responsibleDivisionId ??
                null,
              dto.responsibleDepartmentId ??
                current.responsibleDepartmentId ??
                null,
              tx,
              dto.parentId || null,
              id, // exclude self ID
            );

            this.validatePermissions(permissions, newParent);
          } else {
            const oldParent = await this.workEntityRepository.getMeta(
              current.parentId,
              tx,
            );
            this.validateParentChild(null, entityType);
            this.compareNames(
              dto.name || current.name,
              current.typeId,
              oldParent.name,
              oldParent.typeId,
            );
          }
          if (isAssignedToOP) {
            throw new BadRequestException(
              WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ATTACHED_TO_OP,
            );
          }

          await this.workEntityRepository.moveNode(
            id,
            dto.parentId ?? null,
            tx,
          );
        }

        if (dto.removeChildrenIds?.length) {
          const direct = await this.workEntityRepository.getDirectChildren(
            id,
            tx,
          );
          const directIds = new Set(direct.map((d) => d.id));
          const invalid = dto.removeChildrenIds.filter(
            (id) => !directIds.has(id),
          );
          if (invalid.length) {
            throw new BadRequestException(
              WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
            );
          }
          const childrenAreAssignedToOP =
            await this.checkAreWorkEntitiesAssignedToOP(
              dto.removeChildrenIds,
              tx,
            );
          if (childrenAreAssignedToOP) {
            throw new BadRequestException(
              WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ATTACHED_TO_OP,
            );
          }

          // prevent same ids in deleted and added children
          const addExistingIds = new Set(
            (dto.addChildren ?? [])
              .filter((c) => c.existingId != null)
              .map((c) => c.existingId!),
          );
          const overlap = dto.removeChildrenIds.filter((x) =>
            addExistingIds.has(x),
          );
          if (overlap.length) {
            throw new BadRequestException(
              WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ATTACHED_TO_OP,
            );
          }

          // validate that nodes don't have children
          for (const removeId of dto.removeChildrenIds) {
            const hasChildren = await this.workEntityRepository.hasChildren(
              removeId,
              tx,
            );
            if (hasChildren) {
              throw new BadRequestException(
                WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_WITH_CHILDREN_CANNOT_BE_DELETED,
              );
            }

            const childEntity =
              await this.workEntityRepository.getRowWithParent(removeId, tx);
            this.validatePermissions(permissions, childEntity);
          }

          await this.workEntityRepository.deleteMany(dto.removeChildrenIds, tx);
        }

        if (dto.addChildren?.length) {
          for (const child of dto.addChildren) {
            if (child.parentId !== undefined) {
              throw new BadRequestException(
                WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
              );
            }
            if (child.existingId != null) {
              const childMeta = await this.workEntityRepository.getMeta(
                child.existingId,
                tx,
              );
              if (!childMeta) {
                throw new NotFoundException(
                  WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
                );
              }
              if (
                childMeta.typeId !== 4 ||
                childMeta.depth !== 1 ||
                (await this.workEntityRepository.hasChildren(
                  child.existingId,
                  tx,
                ))
              ) {
                throw new BadRequestException(
                  WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
                );
              }
              this.validateParentChild(entityType, childMeta.typeId);
              const childIsAssignedToOP =
                await this.checkIsWorkEntityAssignedToOP(child.existingId, tx);
              if (childIsAssignedToOP) {
                throw new BadRequestException(
                  WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ATTACHED_TO_OP,
                );
              }

              const childEntity =
                await this.workEntityRepository.getRowWithParent(
                  child.existingId,
                  tx,
                );
              this.validatePermissions(permissions, childEntity);

              // validate existing child name against parent name
              this.compareNames(
                childEntity.name,
                childEntity.typeId,
                current.name,
                current.typeId,
              );
              await this.validateUniqueName(
                childEntity.typeId,
                childEntity.name,
                childEntity.responsibleDivisionId ?? null,
                childEntity.responsibleDepartmentId ?? null,
                tx,
                id,
                childEntity.id, // exclude self ID
              );

              await this.workEntityRepository.attachChild(
                child.existingId,
                id,
                tx,
              );
            } else {
              this.validateParentChild(entityType, child.typeId);
              this.validatePermissions(permissions, { ...child } as any);
              await this.createNodeRecursive(child, id, user, tx, permissions);
            }
          }
        }

        // get opIdsForRename for mongo transaction
        let opIdsForRename: string[] = [];
        if (nameChanged && isAssignedToOP) {
          const workEntitiesOPs =
            await this.workEntityToOperationPlansRepository.findAllByWorkEntityId(
              id,
              tx,
            );
          opIdsForRename = workEntitiesOPs.map((we) => we.operationPlanId);
        }

        const [row, children] = await Promise.all([
          this.workEntityRepository.getRowWithParent(id, tx),
          this.workEntityRepository.getDirectChildren(id, tx),
        ]);

        return {
          node: toWorkEntityNode({ ...row }, children),
          opIdsForRename,
          before: {
            name: current.name,
            responsibleDivisionId: current.responsibleDivisionId,
            responsibleDepartmentId: current.responsibleDepartmentId,
            parentId: current.parentId,
          },
          beforeChildrenNames: beforeChildren
            .map((child) => child.name)
            .join(', '),
        };
      });

    if (opIdsForRename.length) {
      try {
        await this.operationPlanComponentService.updateOPWorkEntities(
          opIdsForRename,
          node,
        );
      } catch (err) {
        this.logger.error(
          'Error updating work entities in operation plans:',
          err,
        );
      }
    }

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx && node) {
      const after = {
        name: node.name,
        responsibleDivisionId: node.responsibleDivisionId ?? null,
        responsibleDepartmentId: node.responsibleDepartmentId ?? null,
        parentId: node.parentId ?? null,
      };
      const changes = this.auditLogService.diffChanges(before, after, [
        'name',
        'responsibleDivisionId',
        'responsibleDepartmentId',
        'parentId',
      ]);
      const parentChange = changes.find(
        (change) => change.field === 'parentId',
      );
      if (parentChange) {
        parentChange.field = 'linkedTo';
        parentChange.oldValue = await this.resolveLinkedParentLabel(
          before.parentId,
        );
        parentChange.newValue = await this.resolveLinkedParentLabel(
          after.parentId,
        );
      }

      const afterChildrenNames = (node.children ?? [])
        .map((child) => child.name)
        .join(', ');
      if (
        normalizeMultiValueNameList(beforeChildrenNames) !==
        normalizeMultiValueNameList(afterChildrenNames)
      ) {
        changes.push({
          field: 'linkedItems',
          oldValue: beforeChildrenNames || null,
          newValue: afterChildrenNames || null,
        });
      }
      const snapshotExtras =
        await this.buildWorkEntityAuditSnapshotExtras(node);
      this.auditLogService.logUpdate({
        entityType: this.workEntityAuditType(node.typeId),
        entityId: node.id,
        entityName: node.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.workEntityAuditMetadata(node),
        changes,
        snapshot: {
          typeId: node.typeId,
          name: node.name,
          parentId: node.parentId ?? null,
          ...snapshotExtras,
        },
      });
    }

    return node;
  }

  async delete(id: number, user: User): Promise<void> {
    const deletedSnapshot = await this.sequelize.transaction(async (tx) => {
      const workEntity = await this.workEntityRepository.getRowWithParent(
        id,
        tx,
      );
      if (!workEntity) {
        throw new NotFoundException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
        );
      }

      const permissions = await this.getPermissions(user, false, tx);
      this.validatePermissions(permissions, workEntity);

      const isAssignedToOP = await this.checkIsWorkEntityAssignedToOP(id, tx);
      if (isAssignedToOP) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ATTACHED_TO_OP,
        );
      }
      const hasChildren = await this.workEntityRepository.hasChildren(id, tx);
      if (hasChildren) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_WITH_CHILDREN_CANNOT_BE_DELETED,
        );
      }

      await this.workEntityRepository.deleteMany([id], tx);
      return workEntity;
    });

    const actorCtx = await this.auditActorContext.forUser(user);
    if (actorCtx && deletedSnapshot) {
      const snapshotExtras =
        await this.buildWorkEntityAuditSnapshotExtras(deletedSnapshot);
      this.auditLogService.logDelete({
        entityType: this.workEntityAuditType(deletedSnapshot.typeId),
        entityId: id,
        entityName: deletedSnapshot.name,
        actor: actorCtx.actor,
        ...(actorCtx.actorRoles?.length
          ? { actorRoles: actorCtx.actorRoles }
          : {}),
        metadata: this.workEntityAuditMetadata(deletedSnapshot),
        snapshot: {
          typeId: deletedSnapshot.typeId,
          name: deletedSnapshot.name,
          parentId: deletedSnapshot.parentId ?? null,
          ...snapshotExtras,
        },
      });
    }
  }

  async getAllEntities(user: User) {
    const allDepartmentsIds = await this.departmentRepository.findAll();
    const allDivisionsIds = await this.divisionRepository.findAll();

    // PLATFORM_ADMINISTRATOR gets all entities
    if (
      user.roles.some(
        (userRole) => userRole.role === ERole.PLATFORM_ADMINISTRATOR,
      )
    ) {
      return {
        divisionsIds: allDivisionsIds.map((item) => ({
          id: item.id,
          shortName: item.shortName,
          fullName: item.fullName,
        })),
        departmentsIds: allDepartmentsIds.map((item) => ({
          id: item.id,
          shortName: item.shortName,
          fullName: item.fullName,
        })),
      };
    }

    // EXECUTIVE and DELEGATED_AUTHORITY - cluster-based permissions
    if (
      user.roles.some((userRole) =>
        [ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(userRole.role),
      )
    ) {
      const clusterIds = new Set<number>();
      for (const userRole of user.roles) {
        if (
          [ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(userRole.role)
        ) {
          for (const ra of userRole.roleAssignments) {
            if (ra.entityType === EUserAssignment.CLUSTER) {
              clusterIds.add(ra.entityId);
            }
          }
        }
      }
      const { divisionIds: divIds, departmentIds: depIds } =
        await this.clusterRepository.findDivisionAndDepartmentIdsByClusterIds(
          Array.from(clusterIds),
        );

      const allowedDivisionIds = new Set(divIds);
      const allowedDepartmentIds = new Set(depIds);

      return {
        divisionsIds: allDivisionsIds
          .filter((item) => allowedDivisionIds.has(item.id))
          .map((item) => ({
            id: item.id,
            shortName: item.shortName,
            fullName: item.fullName,
          })),
        departmentsIds: allDepartmentsIds
          .filter((item) => allowedDepartmentIds.has(item.id))
          .map((item) => ({
            id: item.id,
            shortName: item.shortName,
            fullName: item.fullName,
          })),
      };
    }

    return {
      divisionsIds: [],
      departmentsIds: [],
    };
  }

  private async validateUniqueName(
    typeId: number,
    name: string,
    responsibleDivisionId: number | null,
    responsibleDepartmentId: number | null,
    tx: Transaction,
    parentId?: number | null,
    excludedId?: number | null,
  ) {
    // Validation: for types 1 and 2 - unique name across application
    if ([1, 2].includes(typeId)) {
      const exists = await this.workEntityRepository.existsByTypeAndName(
        name,
        excludedId,
        tx,
      );
      if (exists) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_NAME_FOR_INITIATIVE_OR_PROGRAMME,
        );
      }
    }

    // Validation: for types 3 and 4 - unique name across responsible divisions/departments
    const { divisionId, departmentIds } =
      await this.workEntityRepository.getResponsibleScope(
        responsibleDivisionId ?? null,
        responsibleDepartmentId ?? null,
        tx,
      );

    const exists =
      await this.workEntityRepository.existsByNameInResponsibleScope(
        name,
        divisionId,
        departmentIds,
        excludedId,
        tx,
      );
    if (exists) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_NAME_FOR_PROJECT_OR_KEY_ACTIVITY,
      );
    }

    // Validation: for type 4 must be unique across Initiative/Program/Project it is created for
    if (typeId === 4 && parentId != null) {
      const rows = await this.workEntityRepository.getAllParents(parentId, tx);
      const existsInParents = rows.some(
        (r) => r.name.toLowerCase().trim() === name.toLowerCase().trim(),
      );
      if (existsInParents) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_NAME_FOR_PROJECT_OR_KEY_ACTIVITY,
        );
      }
    }
  }

  async getByType(
    typeId: number,
    dto: GetByTypeDto,
    user: User,
  ): Promise<IPaginationOutput<TWorkEntityMinimalRow>> {
    if (EWorkEntityTypeId[typeId] === undefined) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_PAYLOAD,
      );
    }

    const permissions = await this.getPermissions(
      user,
      true,
      undefined,
      this.isStandardUserOnly(user) && dto.operationPlanId
        ? { operationPlanId: dto.operationPlanId }
        : undefined,
    );
    const { count, rows } = await this.workEntityRepository.findByTypeMinimal(
      typeId,
      dto,
      permissions,
    );

    return { count, rows };
  }

  // Operation plan block
  async assignWorkEntityToOP(
    workEntityIds: number[],
    operationPlanId: string,
    tx?: Transaction,
  ) {
    const uniqueIds = [...new Set(workEntityIds)];
    const workEntitiesIds = (
      await this.workEntityRepository.findByIdsMinimal(uniqueIds, tx)
    ).map((we) => we.id);

    const data = uniqueIds
      .map((id) => {
        return {
          workEntityId: id,
          operationPlanId,
        };
      })
      .filter((i) => workEntitiesIds.includes(i.workEntityId));
    await this.workEntityToOperationPlansRepository.bulkCreate(data, tx);
  }

  async unAssignWorkEntitiesFromOP(operationPlanId: string, tx?: Transaction) {
    await this.workEntityToOperationPlansRepository.unAssignWorkEntitiesFromOP(
      operationPlanId,
      tx,
    );
  }

  async checkIsWorkEntityAssignedToOP(
    workEntityId: number,
    tx?: Transaction,
  ): Promise<boolean> {
    return await this.workEntityToOperationPlansRepository.anyAssignedForIds(
      [workEntityId],
      tx,
    );
  }
  async checkAreWorkEntitiesAssignedToOP(
    workEntityIds: number[],
    tx?: Transaction,
  ): Promise<boolean> {
    return await this.workEntityToOperationPlansRepository.anyAssignedForIds(
      workEntityIds,
      tx,
    );
  }

  async getOPsByWorkEntityId(
    id: number,
    dto: PaginationDto,
    user: User,
  ): Promise<IPaginationOutput<TOpRef>> {
    const workEntity = await this.workEntityRepository.getRowWithParent(id);
    if (!workEntity) {
      throw new NotFoundException(
        WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
      );
    }
    const permissions = await this.getPermissions(user, true);
    this.validatePermissions(permissions, workEntity);

    const operationPlanIds =
      await this.workEntityToOperationPlansRepository.findOPsByWWorkEntityId(
        id,
      );
    if (operationPlanIds.length === 0) {
      return { count: 0, rows: [] };
    }

    //pagination
    const { page, limit } = dto;
    const offset = (page - 1) * limit;
    const pageIds = operationPlanIds.slice(offset, offset + limit);
    const uniquePageIds = Array.from(new Set(pageIds));

    const documents = await this.operationPlanRepository.findAllByIdsArr(
      uniquePageIds,
      { _id: 1, title: 1 },
    );
    const titleById = new Map(documents.map((d) => [String(d._id), d.title]));

    const rows: TOpRef[] = pageIds.map((opId) => ({
      id: opId,
      title: titleById.get(opId) ?? null,
    }));

    return { count: rows.length, rows };
  }

  private compareNames(
    childName: string,
    childType: number,
    parentName: string,
    parentType: number,
  ) {
    if (
      childType === 2 &&
      parentType === 1 &&
      childName.toLowerCase().trim() === parentName.toLowerCase().trim()
    ) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_NAME_FOR_INITIATIVE_OR_PROGRAMME,
      );
    }

    if (
      childType === 4 &&
      parentType === 3 &&
      childName.toLowerCase().trim() === parentName.toLowerCase().trim()
    ) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_NAME_FOR_PROJECT_OR_KEY_ACTIVITY,
      );
    }
  }

  async getPermissions(
    user: User,
    viewOnly = true,
    tx?: Transaction,
    opts?: { operationPlanId?: string },
  ): Promise<TPermissionScope> {
    // admin roles flow - only PLATFORM_ADMINISTRATOR gets full access
    if (
      user.roles.some(
        (userRole) => userRole.role === ERole.PLATFORM_ADMINISTRATOR,
      )
    ) {
      return { all: true, divisions: new Set(), departments: new Set() };
    }

    // EXECUTIVE and DELEGATED_AUTHORITY - cluster-based permissions
    if (
      user.roles.some((userRole) =>
        [ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(userRole.role),
      )
    ) {
      const clusterIds = new Set<number>();
      for (const userRole of user.roles) {
        if (
          [ERole.EXECUTIVE, ERole.DELEGATED_AUTHORITY].includes(userRole.role)
        ) {
          for (const ra of userRole.roleAssignments) {
            if (ra.entityType === EUserAssignment.CLUSTER) {
              clusterIds.add(ra.entityId);
            }
          }
        }
      }
      const { divisionIds: divIds, departmentIds: depIds } =
        await this.clusterRepository.findDivisionAndDepartmentIdsByClusterIds(
          Array.from(clusterIds),
          tx,
        );
      return {
        all: false,
        divisions: new Set(divIds),
        departments: new Set(depIds),
      };
    }

    // Standard user flow
    if (this.isStandardUserOnly(user) && opts?.operationPlanId) {
      const { entityId, entityType } =
        await this.operationPlanRepository.getOPEntityIdAndType(
          opts.operationPlanId,
        );
      if (!entityId || !entityType) {
        return { all: false, divisions: new Set(), departments: new Set() };
      }

      // get user role assignments
      const divisionsIds: number[] = [];
      const departmentsIds: number[] = [];
      const userRole = user.roles.find((ur) => ur.role === ERole.STANDARD_USER);
      if (userRole) {
        for (const ra of userRole.roleAssignments) {
          if (ra.entityType === EUserAssignment.DIVISION) {
            divisionsIds.push(ra.entityId);
          } else if (ra.entityType === EUserAssignment.DEPARTMENT) {
            departmentsIds.push(ra.entityId);
          }
        }
      } else {
        return { all: false, divisions: new Set(), departments: new Set() };
      }

      return {
        all: false,
        divisions: new Set(divisionsIds),
        departments: new Set(departmentsIds),
      };
    }

    // Elevated user flow
    const divisionsIds: number[] = [];
    const departmentsIds: number[] = [];

    for (const userRole of user.roles) {
      if (
        [
          ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
          ERole.DEPARTMENT_ADMINISTRATOR,
          ERole.MANAGING_DIRECTOR,
          ERole.DIVISION_ADMINISTRATOR,
          ERole.PERSONAL_ASSISTANT,
        ].includes(userRole.role)
      ) {
        for (const ra of userRole.roleAssignments) {
          if (ra.entityType === EUserAssignment.DIVISION) {
            divisionsIds.push(ra.entityId);
          } else if (ra.entityType === EUserAssignment.DEPARTMENT) {
            departmentsIds.push(ra.entityId);
          }
        }
      }
    }

    const uniqueDivs = Array.from(new Set(divisionsIds));
    if (uniqueDivs.length) {
      const children = await this.departmentRepository.findAllByDivisionIdsArr(
        uniqueDivs,
        tx,
      );
      departmentsIds.push(...children.map((c) => c.id));
    }

    if (viewOnly && departmentsIds.length) {
      const departmentIds =
        await this.departmentRepository.findAllDivisionIdsForDepartments(
          Array.from(new Set(departmentsIds)),
          tx,
        );
      for (const id of departmentIds) if (id) divisionsIds.push(id);
    }

    return {
      all: false,
      divisions: new Set(divisionsIds),
      departments: new Set(departmentsIds),
    };
  }

  private validatePermissions(
    permissions: TPermissionScope,
    workEntity: IWorkEntityRowBase,
  ) {
    if (permissions.all || [1, 2].includes(workEntity.typeId)) {
      return;
    }

    if (
      workEntity.responsibleDivisionId &&
      !permissions.divisions.has(workEntity.responsibleDivisionId)
    ) {
      throw new NotFoundException(
        WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ACCESS_FORBIDDEN,
      );
    }
    if (
      workEntity.responsibleDepartmentId &&
      !permissions.departments.has(workEntity.responsibleDepartmentId)
    ) {
      throw new NotFoundException(
        WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_ACCESS_FORBIDDEN,
      );
    }
  }

  async getImportTemplate() {
    if (this.appConfigService.appEnv === ENodeEnv.LOCAL) {
      const p = path.resolve(
        process.cwd(),
        'assets',
        'import-templates',
        'OP_Plan_Elements_Template.csv',
      );
      return createReadStream(p);
    }

    const fileKey =
      this.appConfigService.awsS3WorkEntitiesImportTemplateFileName;
    const bucketName =
      this.appConfigService.awsS3BucketNameWorkEntitiesImportTemplate;

    return await this.fileService.getFileFromS3(bucketName, fileKey);
  }

  async processUpload(
    file: Express.Multer.File,
    contextDto: UploadWorkEntitiesContextDto,
    fileDto: ClassConstructor<UploadWorkEntitiesViaCsvDto>,
    user: User,
  ): Promise<TProcessUploadWorkEntityResult> {
    if (!file?.buffer) throw new BadRequestException('No file');
    const { records, headers } = parseSpreadsheetToRows(
      file.buffer,
      file.mimetype,
      file.originalname,
    );
    if (!records.length) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.EMPTY_FILE_UPLOAD,
      );
    }
    const normalizedHeaders = validateHeader(headers);
    const normalizedRecords = records.filter(
      (r) => !isEmptyRow(r, WORK_ENTITY_IMPORT_HEADERS),
    );

    // 0. Validate responsible from context
    const { responsibleKind, responsibleId } = contextDto;
    let adminEntity: any | undefined;
    if (responsibleKind === EWorkEntityResponsibleKind.DIVISION) {
      adminEntity = await this.divisionRepository.findOne(responsibleId);
    } else if (responsibleKind === EWorkEntityResponsibleKind.DEPARTMENT) {
      adminEntity = await this.departmentRepository.findOne(responsibleId);
    }
    if (!adminEntity) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.RESPONSIBLE_NOT_FOUND,
      );
    }

    // 1. Main validation against DTO
    const validations = await validateRows(normalizedRecords, fileDto);

    // 2. Work Entities basic hierarchy pre-validation
    for (const v of validations) {
      const hierarchyError = validateWorkEntityRowHierarchy(v.raw);
      if (hierarchyError) {
        v.errors.push(hierarchyError);
      }
    }

    // in-file duplicates detection
    const seen = new Set<string>();
    validations.forEach((v) => {
      if (v.errors.length) return;
      const key = makeRowKey(v.raw);
      if (seen.has(key)) {
        v.errors.push(
          'This combination of OP plan elements already exists in the file.',
        );
      } else {
        seen.add(key);
      }
    });

    // 3. Work Entities main validation and insert
    const permissions = await this.getPermissions(user, false);
    const tasks = buildWorkEntitiesInsertTasks(validations, contextDto);
    const outerTx = await this.sequelize.transaction();
    let inserted = 0;

    try {
      for (const { root, rows: rowRefs } of tasks) {
        // per row transaction
        try {
          await this.sequelize.transaction(
            { transaction: outerTx },
            async (rowTx) => {
              await this.createNodeRecursive(
                root,
                null,
                user,
                rowTx,
                permissions,
              );
            },
          );
          inserted += rowRefs.length;
        } catch (insertErr) {
          const msg = pickMessage(insertErr);
          for (const r of rowRefs) r.errors.push(msg);
        }
      }

      const invalid = validations.filter((v) => v.errors.length);
      if (invalid.length) {
        await outerTx.rollback();
        const filename = `work-entities-upload-errors-${new Date().toISOString().slice(0, 10)}.csv`;
        const csv = buildErrorCsv(validations, normalizedHeaders, 'errors');
        return {
          result: 'csv-error' as const,
          filename,
          csv,
        };
      }

      await outerTx.commit();
      return { result: 'ok', inserted };
    } catch (err) {
      await outerTx.rollback();
      throw new HttpException(err?.response, err?.status || 500);
    }
  }
}
