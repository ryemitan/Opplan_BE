import { Injectable } from '@nestjs/common';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';

@Injectable()
export class WorkEntityRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async insertNode(
    typeId: number,
    name: string,
    parentId: number | null,
    tx: Transaction,
  ): Promise<any> {
    if (parentId === null) {
      const [rows] = await this.sequelize.query(
        `WITH new_id AS (SELECT nextval('work_entity_id_seq') AS id)
        INSERT INTO work_entity (id, "typeId", path, name)
        SELECT
          id,
          :typeId,
          text2ltree(id::text),
          :name
        FROM new_id
        RETURNING id, "typeId", path, name;`,
        {
          replacements: { typeId, name },
          transaction: tx,
        },
      );
      return (rows as any[])[0];
    } else {
      const [rows] = await this.sequelize.query(`
        WITH
          parent AS (SELECT path FROM work_entity WHERE id = :parentId),
          new_id AS (SELECT nextval('work_entity_id_seq') AS id)
          INSERT INTO work_entity (id, "typeId", path, name)
          SELECT
            new_id.id,
            :typeId,
            parent.path || text2ltree(new_id.id::text),
            :name
          FROM new_id
          JOIN parent ON TRUE
          RETURNING id, "typeId", path, name;`,
        {
          replacements: { typeId, parentId, name },
          transaction: tx,
        },
      );
      if (!(rows as any[]).length) {
        throw new Error('Parent not found');
      }
      return (rows as any[])[0];
    }
  }

  // async findMany(): Promise<IFullDbWorkProgram[]> {
  //   return await WorkProgram.findAll({
  //     attributes: ['id', 'name'],
  //     include: [
  //       {
  //         model: Department,
  //         as: 'departments',
  //         required: false,
  //         attributes: ['id', 'shortName'],
  //         through: { attributes: [] },
  //       },
  //       {
  //         model: Division,
  //         as: 'divisions',
  //         required: false,
  //         attributes: ['id', 'shortName'],
  //         through: { attributes: [] },
  //       },
  //     ],
  //     order: [['id', 'ASC']],
  //   });
  // }
}
