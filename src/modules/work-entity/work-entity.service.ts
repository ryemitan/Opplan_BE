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

@Injectable()
export class WorkEntityService {
  constructor(
    private readonly sequelize: Sequelize,
    private workEntityRepository: WorkEntityRepository,
  ) {}

  async add(dto: CreateWorkEntityDto, user: User): Promise<any> {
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

  private validateParentChild(parentTypeId: number, childTypeId: number) {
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
}
