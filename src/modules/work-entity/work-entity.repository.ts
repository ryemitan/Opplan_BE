import { Injectable } from '@nestjs/common';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CreateWorkEntityDto } from './dto/create-work-entity.dto';
import { IFullDbWorkEntity } from './interfaces/full-db-work-entity.interface';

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
        `WITH
          new_id AS (SELECT nextval('work_entity_id_seq') AS id)
          INSERT INTO work_entity (id, "typeId", path, name)
          SELECT
            id,
            :typeId,
            text2ltree(id::text),
            :name
          FROM new_id
          RETURNING id, "typeId", path, name;
        `,
        {
          replacements: { typeId, name },
          transaction: tx,
        },
      );
      return (rows as any[])[0];
    } else {
      const [rows] = await this.sequelize.query(
        `WITH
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
          RETURNING id, "typeId", path, name;
        `,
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

  async getMeta(
    id: number,
    tx?: Transaction,
  ): Promise<{
    id: number;
    typeId: 1 | 2 | 3 | 4;
    name: string;
    depth: number | null;
  } | null> {
    const [rows] = await this.sequelize.query(
      `SELECT id, "typeId", name, nlevel(path) AS depth
      FROM work_entity
      WHERE id = :id`,
      { replacements: { id }, transaction: tx },
    );
    // @TODO: Add work-entity interface
    return (rows as any[])[0] || null;
  }

  async hasChildren(id: number, tx: Transaction): Promise<boolean> {
    const [rows] = await this.sequelize.query(
      `WITH
        root AS (SELECT path FROM work_entity WHERE id = :id)
        SELECT 1
        FROM work_entity w, root
        WHERE w.path <@ root.path AND w.id <> :id
        LIMIT 1
      `,
      { replacements: { id }, transaction: tx },
    );
    return Boolean((rows as any[]).length);
  }

  async attachChild(
    childId: number,
    parentId: number,
    tx: Transaction,
  ): Promise<void> {
    await this.sequelize.query(
      `WITH
        root AS (SELECT path AS old_path FROM work_entity WHERE id = :childId),
        parent AS (SELECT path AS parent_path FROM work_entity WHERE id = :parentId)
        UPDATE work_entity w
        SET path = (SELECT parent_path FROM parent) || subpath(w.path, 0)
        FROM root
        WHERE w.path <@ root.old_path
      `,
      { replacements: { childId, parentId }, transaction: tx },
    );
  }

  async findAllFlat(
    rootId?: number,
    tx?: Transaction,
  ): Promise<Array<IFullDbWorkEntity>> {
    if (rootId == null) {
      const [rows] = await this.sequelize.query(
        `
          SELECT
            w.id,
            w."typeId",
            w.name,
            nlevel(w.path) AS depth,
            w.path::text AS path,
            p.id AS "parentId"
          FROM work_entity w
          LEFT JOIN work_entity p ON p.path = subpath(w.path, 0, nlevel(w.path) - 1)
          ORDER BY w.path;
        `,
        { transaction: tx },
      );
      return rows as IFullDbWorkEntity[];
    } else {
      const [rows] = await this.sequelize.query(
        `WITH
          root AS (SELECT path AS root_path FROM work_entity WHERE id = :rootId)
          SELECT
            w.id,
            w."typeId",
            w.name,
            nlevel(w.path) AS depth,
            w.path::text AS path,
            p.id AS "parentId"
          FROM work_entity w
          JOIN root ON w.path <@ root.root_path
          LEFT JOIN work_entity p ON p.path = subpath(w.path, 0, nlevel(w.path) - 1)
          ORDER BY w.path;
        `,
        { replacements: { rootId }, transaction: tx },
      );
      return rows as IFullDbWorkEntity[];
    }
  }

  async lockNode(id: number, tx: Transaction) {
    await this.sequelize.query(
      `SELECT id FROM work_entity WHERE id = :id FOR UPDATE`,
      { replacements: { id }, transaction: tx },
    );
  }

  async lockSubtree(id: number, tx: Transaction) {
    await this.sequelize.query(
      `WITH
        root AS (SELECT path FROM work_entity WHERE id = :id)
        SELECT w.id
        FROM work_entity w, root
        WHERE w.path <@ root.path
        FOR UPDATE
      `,
      { replacements: { id }, transaction: tx },
    );
  }

  async updateName(id: number, name: string, tx: Transaction) {
    await this.sequelize.query(
      `UPDATE work_entity SET name = :name WHERE id = :id`,
      { replacements: { id, name }, transaction: tx },
    );
  }

  async moveNode(id: number, parentId: number | null, tx: Transaction) {
    if (parentId === null) {
      await this.sequelize.query(
        `WITH
          root AS (
            SELECT path AS old_path, nlevel(path) AS d
            FROM work_entity WHERE id = :id
          )
          UPDATE work_entity w
          SET path = subpath(w.path, (SELECT d - 1 FROM root))
          FROM root
          WHERE w.path <@ root.old_path
        `,
        { replacements: { id, parentId }, transaction: tx },
      );
    } else {
      await this.sequelize.query(
        `WITH
          root AS (
            SELECT path AS old_path, nlevel(path) AS d
            FROM work_entity WHERE id = :id
          ),
          parent AS (
            SELECT path AS parent_path
            FROM work_entity WHERE id = :parentId
          )
          UPDATE work_entity w
          SET path = (SELECT parent_path FROM parent) || subpath(w.path, (SELECT d - 1 FROM root))
          FROM root, parent
          WHERE w.path <@ root.old_path
        `,
        { replacements: { id, parentId }, transaction: tx },
      );
    }
  }

  async getDirectChildren(id: number, tx?: Transaction): Promise<any> {
    const [rows] = await this.sequelize.query(
      `
        SELECT c.id, c."typeId"
        FROM work_entity p
        JOIN work_entity c ON subpath(c.path, 0, nlevel(c.path) - 1) = p.path
        WHERE p.id = :parentId
        ORDER BY c.path
      `,
      { replacements: { parentId: id }, transaction: tx },
    );
    return rows as any[];
  }

  async deleteNodes(ids: number[], tx?: Transaction) {
    if (!ids.length) return;

    await this.sequelize.query(
      `DELETE FROM work_entity w
      USING work_entity r
      WHERE r.id = ANY($ids) AND w.path <@ r.path
      `,
      { bind: { ids }, transaction: tx },
    );
  }
}
