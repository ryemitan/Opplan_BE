import { Injectable } from '@nestjs/common';
import { WorkEntityRepository } from './work-entity.repository';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';
import { User } from '@common/database/models/user.model';
import { Sequelize } from 'sequelize-typescript';
import { Transaction } from 'sequelize';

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

    // const tx = await this.sequelize.transaction();
    // const result = await this.workEntityRepository.insertNode(dto, tx);
    // await tx.commit();
    // return result;
  }

  private async createNodeRecursive(
    dto: CreateWorkEntityDto,
    parentId: number | null,
    tx: Transaction,
  ): Promise<any> {
    // validate parentId ->
    // validate dto.children ->

    const createdNode = await this.workEntityRepository.insertNode(
      dto.typeId,
      dto.name,
      parentId,
      tx,
    );
    if (dto.children?.length) {
      createdNode.children = [];
      for (const child of dto.children) {
        createdNode.children.push(
          await this.createNodeRecursive(child, createdNode.id, tx),
        );
      }
    }
    console.log('Created node:', createdNode);
    return createdNode;
  }

  async findMany(): Promise<WorkEntity[]> {
    return;
    // return await this.workEntityRepository.findMany();
  }
}
