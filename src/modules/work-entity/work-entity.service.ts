import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { WorkEntityRepository } from './work-entity.repository';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';
import { User } from '@common/database/models/user.model';
import { Sequelize } from 'sequelize-typescript';
import { Transaction } from 'sequelize';
import { WORK_ENTITY_ERROR_VOCABULARY } from '@common/error-vocabularies/work-entity.error.vocabulary';
import { IPaginationOutput } from '@common/interfaces/pagination-output.interface';
import { WorkEntityEntity } from './entities/work-entity.entity';
import { UpdateWorkEntityDto } from './dto/update-work-entity.dto';

@Injectable()
export class WorkEntityService {
  constructor(
    private readonly sequelize: Sequelize,
    private workEntityRepository: WorkEntityRepository,
  ) {}

  async create(dto: CreateWorkEntityDto, user: User): Promise<any> {
    // @TODO: validate user - workentities rules
    // Insert into repo in one transaction
    return await this.sequelize.transaction(async (tx) => {
      const parentId = dto.parentId || null;
      return await this.createNodeRecursive(dto, parentId, tx);
    });
  }

  private async createNodeRecursive(
    dto: CreateWorkEntityDto,
    parentId: number | null,
    tx: Transaction,
  ): Promise<any> {
    // @TODO:
    // validate if entities exist in any OPs -> throw if true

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

      await this.workEntityRepository.attachChild(dto.existingId, parentId, tx);

      return {
        id: dto.existingId,
        typeId: 4,
        parentId,
        children: [],
      };
    }

    if (!dto.typeId || !dto.name) {
      throw new BadRequestException(
        WORK_ENTITY_ERROR_VOCABULARY.INVALID_PAYLOAD,
      );
    }
    this.validateResponsible(dto);

    if (parentId == null) {
      // Validation Rule: Only INITIATIVE or KEY-ACTIVITY can be created as root.
      if (![1, 4].includes(dto.typeId)) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_HIERARCHY,
        );
      }
    } else {
      const parentMeta = await this.workEntityRepository.getMeta(parentId, tx);
      if (!parentMeta) {
        throw new NotFoundException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
        );
      }
      this.validateParentChild(parentMeta.typeId, dto.typeId);
    }

    const createdNode = await this.workEntityRepository.insertNode(
      dto.typeId,
      dto.name,
      parentId,
      tx,
    );

    // Recurse for children
    if (dto.children?.length) {
      createdNode.children = [];
      for (const child of dto.children) {
        const childNode = await this.createNodeRecursive(
          child,
          createdNode.id,
          tx,
        );
        createdNode.children.push(childNode);
      }
    }
    return createdNode;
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

  private validateResponsible(dto: CreateWorkEntityDto) {
    // @TODO: Also validate the existence of responsible entities. Make async.
    //
    const hasDiv = !!dto.responsibleDivisionId;
    const hasDep = !!dto.responsibleDepartmentId;

    if (dto.typeId === 4) {
      if (hasDiv === hasDep) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_PAYLOAD,
        );
      }
    } else {
      if (hasDiv || hasDep) {
        throw new BadRequestException(
          WORK_ENTITY_ERROR_VOCABULARY.INVALID_PAYLOAD,
        );
      }
    }
  }

  async getTree(rootId?: number): Promise<IPaginationOutput<WorkEntityEntity>> {
    const rows = await this.workEntityRepository.findAllFlat(rootId);
    const map = new Map<number, WorkEntityEntity>();
    for (const r of rows) {
      map.set(r.id, { id: r.id, name: r.name, typeId: r.typeId, children: [] });
    }

    const roots: WorkEntityEntity[] = [];
    for (const r of rows) {
      const node = map.get(r.id)!;
      if (r.parentId == null || !map.has(r.parentId)) {
        roots.push(node);
      } else {
        map.get(r.parentId)!.children.push(node);
      }
    }

    return { count: roots.length, rows: roots };
  }

  async update(id: number, dto: UpdateWorkEntityDto, user: User): Promise<any> {
    return this.sequelize.transaction(async (tx) => {
      // @TODO:
      // validate if entities exist in any OPs -> throw if true

      // 1. Lock and load
      await this.workEntityRepository.lockNode(id, tx);
      const meta = await this.workEntityRepository.getMeta(id, tx);
      if (!meta) {
        throw new NotFoundException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
        );
      }
      const entityType = meta.typeId;

      if (dto.name) {
        await this.workEntityRepository.updateName(id, dto.name, tx);
      }

      if (dto.parentId !== undefined) {
        if (dto.parentId !== null) {
          const newParent = await this.workEntityRepository.getMeta(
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
        } else {
          this.validateParentChild(null, entityType);
        }

        await this.workEntityRepository.moveNode(id, dto.parentId ?? null, tx);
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
        // @TODO: Check if used in OP?
        //

        await this.workEntityRepository.deleteNodes(dto.removeChildrenIds, tx);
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
            await this.workEntityRepository.attachChild(
              child.existingId,
              id,
              tx,
            );
          } else {
            this.validateParentChild(entityType, child.typeId);
            await this.createNodeRecursive(child, id, tx);
          }
        }
      }

      const updated = await this.workEntityRepository.getMeta(id, tx);
      return updated;
    });
  }

  async delete(id: number, user: User): Promise<void> {
    await this.sequelize.transaction(async (tx) => {
      const meta = await this.workEntityRepository.getMeta(id, tx);
      if (!meta) {
        throw new NotFoundException(
          WORK_ENTITY_ERROR_VOCABULARY.WORK_ENTITY_NOT_FOUND,
        );
      }
      // @TODO: Validate if entity or its children are in OPs
      // If true -> throw

      await this.workEntityRepository.lockSubtree(id, tx);
      await this.workEntityRepository.deleteNodes([id], tx);
    });
  }
}
