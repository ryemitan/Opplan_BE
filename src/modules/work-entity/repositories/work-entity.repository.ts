import { Injectable } from '@nestjs/common';
import { col, fn, literal, Op, Transaction, where } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { UpdateWorkEntityDto } from '../dto/update-work-entity.dto';
import {
  buildWorkEntityNameFuzzyLiteral,
  buildWorkEntityNameFuzzyWhere,
} from '../utils/work-entity-name-search';
import { buildWorkEntitySubstringWhere } from '../utils/work-entity-substring-search.util';
import {
  IWorkEntityRowBase,
  TWorkEntityFullRow,
  TWorkEntityMetaRow,
  TWorkEntityMinimalRow,
} from '../interfaces/work-entity-repository.interface';
import { TWithParentId } from '@common/types/work-entity.types';
import { GetByTypeDto } from '../dto/get-work-entities.dto';
import { DepartmentRepository } from '@modules/department/department.repository';
import { TPermissionScope } from '../interfaces/work-entity-service.interface';

@Injectable()
export class WorkEntityRepository {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly departmentRepository: DepartmentRepository,
  ) {}

  async insertNode(
    typeId: number,
    name: string,
    parentId: number | null,
    responsibleDivisionId: number | null,
    responsibleDepartmentId: number | null,
    tx: Transaction,
  ): Promise<IWorkEntityRowBase> {
    if (parentId === null) {
      const [rows] = await this.sequelize.query(
        `WITH
          new_id AS (SELECT nextval('work_entity_id_seq') AS id)
          INSERT INTO work_entity (id, "typeId", path, name, "responsibleDivisionId", "responsibleDepartmentId")
          SELECT
            id,
            :typeId,
            text2ltree(id::text),
            :name,
            :responsibleDivisionId,
            :responsibleDepartmentId
          FROM new_id
          RETURNING id, "typeId", path, name, "responsibleDivisionId", "responsibleDepartmentId";
        `,
        {
          replacements: {
            typeId,
            name,
            responsibleDivisionId,
            responsibleDepartmentId,
          },
          transaction: tx,
        },
      );
      return (rows as IWorkEntityRowBase[])[0];
    } else {
      const [rows] = await this.sequelize.query(
        `WITH
          parent AS (SELECT path FROM work_entity WHERE id = :parentId),
          new_id AS (SELECT nextval('work_entity_id_seq') AS id)
          INSERT INTO work_entity (id, "typeId", path, name, "responsibleDivisionId", "responsibleDepartmentId")
          SELECT
            new_id.id,
            :typeId,
            parent.path || text2ltree(new_id.id::text),
            :name,
            :responsibleDivisionId,
            :responsibleDepartmentId
          FROM new_id
          JOIN parent ON TRUE
          RETURNING id, "typeId", path, name, "responsibleDivisionId", "responsibleDepartmentId";
        `,
        {
          replacements: {
            typeId,
            parentId,
            name,
            responsibleDivisionId,
            responsibleDepartmentId,
          },
          transaction: tx,
        },
      );
      if (!(rows as IWorkEntityRowBase[]).length) {
        throw new Error('Parent not found');
      }
      return (rows as IWorkEntityRowBase[])[0];
    }
  }

  async getMeta(
    id: number,
    tx?: Transaction,
  ): Promise<TWorkEntityMetaRow | null> {
    const [rows] = await this.sequelize.query(
      `SELECT id, "typeId", name, nlevel(path) AS depth
      FROM work_entity
      WHERE id = :id`,
      { replacements: { id }, transaction: tx },
    );
    return (rows as TWorkEntityMetaRow[])[0] || null;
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
  ): Promise<IWorkEntityRowBase> {
    const [rows] = await this.sequelize.query(
      `WITH
        root AS (SELECT path AS old_path FROM work_entity WHERE id = :childId),
        parent AS (SELECT path AS parent_path FROM work_entity WHERE id = :parentId),
        upd AS (
          UPDATE work_entity w
          SET path = (SELECT parent_path FROM parent) || subpath(w.path, 0)
          FROM root
          WHERE w.path <@ root.old_path
          RETURNING w.id
        )
        SELECT id, "typeId", path::text AS path, name, "responsibleDivisionId", "responsibleDepartmentId"
        FROM work_entity
        WHERE id = :childId
      `,
      { replacements: { childId, parentId }, transaction: tx },
    );
    return (rows as IWorkEntityRowBase[])[0];
  }

  async findAllFlat(
    rootId?: number,
    tx?: Transaction,
  ): Promise<Array<TWorkEntityFullRow>> {
    if (rootId == null) {
      const [rows] = await this.sequelize.query(
        `
          SELECT
            w.id,
            w."typeId",
            wet.name AS "type",
            w.name,
            w."createdAt",
            nlevel(w.path) AS depth,
            w.path::text AS path,
            p.id AS "parentId",
            CASE
              WHEN w."responsibleDivisionId" IS NULL THEN NULL
              ELSE json_build_object(
                'id', w."responsibleDivisionId",
                'shortName', div."shortName",
                'hasAnOpPlan', div."hasAnOpPlan"
              )
            END AS "responsibleDivision",
            CASE
              WHEN w."responsibleDepartmentId" IS NULL THEN NULL
              ELSE json_build_object(
                'id', w."responsibleDepartmentId",
                'shortName', dep."shortName",
                'hasAnOpPlan', dep."hasAnOpPlan"
              )
            END AS "responsibleDepartment"
          FROM work_entity w
          LEFT JOIN work_entity p ON p.path = subpath(w.path, 0, nlevel(w.path) - 1)
          LEFT JOIN division div ON div.id = w."responsibleDivisionId"
          LEFT JOIN department dep ON dep.id = w."responsibleDepartmentId"
          JOIN work_entity_type wet ON wet.id = w."typeId"
          ORDER BY w.path;
        `,
        { transaction: tx },
      );
      return rows as TWorkEntityFullRow[];
    } else {
      const [rows] = await this.sequelize.query(
        `WITH
          root AS (SELECT path AS root_path FROM work_entity WHERE id = :rootId)
          SELECT
            w.id,
            w."typeId",
            wet.name AS "type",
            w.name,
            w."createdAt",
            nlevel(w.path) AS depth,
            w.path::text AS path,
            p.id AS "parentId",
            CASE
              WHEN w."responsibleDivisionId" IS NULL THEN NULL
              ELSE json_build_object(
                'id', w."responsibleDivisionId",
                'shortName', div."shortName",
                'hasAnOpPlan', div."hasAnOpPlan"
              )
            END AS "responsibleDivision",
            CASE
              WHEN w."responsibleDepartmentId" IS NULL THEN NULL
              ELSE json_build_object(
                'id', w."responsibleDepartmentId",
                'shortName', dep."shortName",
                'hasAnOpPlan', dep."hasAnOpPlan"
              )
            END AS "responsibleDepartment"
          FROM work_entity w
          JOIN root ON w.path <@ root.root_path
          LEFT JOIN work_entity p ON p.path = subpath(w.path, 0, nlevel(w.path) - 1)
          LEFT JOIN division div ON div.id = w."responsibleDivisionId"
          LEFT JOIN department dep ON dep.id = w."responsibleDepartmentId"
          JOIN work_entity_type wet ON wet.id = w."typeId"
          ORDER BY w.path;
        `,
        { replacements: { rootId }, transaction: tx },
      );
      return rows as TWorkEntityFullRow[];
    }
  }

  async findIdsMatchingNameFuzzy(
    search: string,
    rootId?: number,
    tx?: Transaction,
  ): Promise<number[]> {
    const nameColumn = rootId == null ? 'name' : 'w.name';
    const fuzzyWhere = buildWorkEntityNameFuzzyWhere(nameColumn, search);
    if (!fuzzyWhere) return [];

    const { sql: nameMatchSql, replacements: fuzzyReplacements } = fuzzyWhere;

    if (rootId == null) {
      const [rows] = await this.sequelize.query(
        `
        SELECT id
        FROM work_entity
        WHERE ${nameMatchSql}
      `,
        {
          replacements: fuzzyReplacements,
          transaction: tx,
        },
      );
      return (rows as { id: number }[]).map((r) => r.id);
    }

    const [rows] = await this.sequelize.query(
      `
        SELECT w.id
        FROM work_entity w
        JOIN work_entity r ON r.id = :rootId
        WHERE w.path <@ r.path
          AND ${nameMatchSql}
      `,
      {
        replacements: {
          ...fuzzyReplacements,
          rootId,
        },
        transaction: tx,
      },
    );
    return (rows as { id: number }[]).map((r) => r.id);
  }

  /**
   * Ids of work entities (at any depth) matching `search` as a case-insensitive
   * substring of name, type label, or responsible short name (AOP-6903). Same
   * "match-ids-at-any-depth" contract as `findIdsMatchingNameFuzzy` so the tree
   * service's prune/expand + permission filtering applies unchanged. Distinct
   * from the `by-type` picker, which keeps its fuzzy matcher.
   */
  async findIdsMatchingSubstring(
    search: string,
    rootId?: number,
    tx?: Transaction,
  ): Promise<number[]> {
    const substringWhere = buildWorkEntitySubstringWhere(search);
    if (!substringWhere) return [];

    const { sql: matchSql, replacements } = substringWhere;
    const joins = `
      LEFT JOIN division div ON div.id = w."responsibleDivisionId"
      LEFT JOIN department dep ON dep.id = w."responsibleDepartmentId"
    `;

    if (rootId == null) {
      const [rows] = await this.sequelize.query(
        `
          SELECT w.id
          FROM work_entity w
          ${joins}
          WHERE ${matchSql}
        `,
        { replacements, transaction: tx },
      );
      return (rows as { id: number }[]).map((r) => r.id);
    }

    const [rows] = await this.sequelize.query(
      `
        SELECT w.id
        FROM work_entity w
        JOIN work_entity r ON r.id = :rootId
        ${joins}
        WHERE w.path <@ r.path
          AND ${matchSql}
      `,
      { replacements: { ...replacements, rootId }, transaction: tx },
    );
    return (rows as { id: number }[]).map((r) => r.id);
  }

  async lockNode(id: number, tx: Transaction) {
    await this.sequelize.query(
      `SELECT id FROM work_entity WHERE id = :id FOR UPDATE`,
      { replacements: { id }, transaction: tx },
    );
  }

  async update(dto: UpdateWorkEntityDto & { id: number }, tx: Transaction) {
    const { id, name, responsibleDivisionId, responsibleDepartmentId } = dto;
    await WorkEntity.update(
      { name, responsibleDivisionId, responsibleDepartmentId },
      { where: { id }, transaction: tx },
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

  async getDirectChildren(
    id: number,
    tx?: Transaction,
  ): Promise<IWorkEntityRowBase[]> {
    const [rows] = await this.sequelize.query(
      `
        SELECT
          c.id,
          c."typeId",
          c.name,
          c.path::text AS path,
          c."responsibleDivisionId",
          c."responsibleDepartmentId"
        FROM work_entity p
        JOIN work_entity c ON subpath(c.path, 0, nlevel(c.path) - 1) = p.path
        WHERE p.id = :parentId
        ORDER BY c.path
      `,
      { replacements: { parentId: id }, transaction: tx },
    );
    return rows as IWorkEntityRowBase[];
  }

  async getRowWithParent(
    id: number,
    tx?: Transaction,
  ): Promise<TWithParentId<IWorkEntityRowBase> | null> {
    const [rows] = await this.sequelize.query(
      `
        SELECT
          w.id,
          w."typeId",
          w.name,
          w.path::text AS path,
          w."responsibleDivisionId",
          w."responsibleDepartmentId",
          p.id AS "parentId"
        FROM work_entity w
        LEFT JOIN work_entity p ON p.path = subpath(w.path, 0, nlevel(w.path) - 1)
        WHERE w.id = :id
      `,
      { replacements: { id }, transaction: tx },
    );
    return (rows as any[])[0] ?? null;
  }

  async getAllParents(
    id: number,
    tx?: Transaction,
  ): Promise<IWorkEntityRowBase[]> {
    const [rows] = await this.sequelize.query(
      `
        SELECT
          a.id,
          a."typeId",
          a.name,
          a.path::text AS path,
          a."responsibleDivisionId",
          a."responsibleDepartmentId"
        FROM work_entity AS a
        JOIN work_entity AS n ON n.id = :id
        WHERE a.path @> n.path
        ORDER BY nlevel(a.path) DESC;
      `,
      { replacements: { id }, transaction: tx },
    );
    return rows as IWorkEntityRowBase[];
  }

  async deleteMany(ids: number[], tx?: Transaction) {
    if (!ids.length) return;

    await WorkEntity.destroy({
      where: { id: { [Op.in]: ids } },
      transaction: tx,
    });
  }

  async existsByTypeAndName(
    name: string,
    excludedId?: number,
    tx?: Transaction,
  ): Promise<boolean> {
    const trimmedName = name.trim().toLowerCase();
    const whereAnd: any[] = [
      where(fn('lower', col('name')), trimmedName),
      { typeId: { [Op.in]: [1, 2] } },
    ];
    if (excludedId != null) whereAnd.push({ id: { [Op.ne]: excludedId } });
    const exists = await WorkEntity.findOne({
      attributes: ['id'],
      where: {
        [Op.and]: whereAnd,
      },
      transaction: tx,
      limit: 1,
    });

    return !!exists;
  }

  async findByTypeMinimal(
    typeId: number,
    dto: GetByTypeDto,
    permissions: TPermissionScope,
    tx?: Transaction,
  ): Promise<{ count: number; rows: TWorkEntityMinimalRow[] }> {
    const { page = 1, limit = 10 } = dto;
    const offset = (page - 1) * limit;

    const and: any[] = [];

    if (dto?.noParent === true) {
      and.push(literal('nlevel(path) = 1'));
    }

    if (!dto?.noParent && dto?.parentId != null) {
      const escParentId = this.sequelize.escape(dto.parentId);
      and.push(
        literal(`
          subpath(path, 0, nlevel(path) - 1) = (SELECT path FROM work_entity WHERE id = ${escParentId})
        `),
      );
    }

    const responsibleOr: any[] = [];
    if (dto?.responsibleDivisionId != null) {
      responsibleOr.push({ responsibleDivisionId: dto.responsibleDivisionId });
    }
    if (dto?.responsibleDepartmentId != null) {
      responsibleOr.push({
        responsibleDepartmentId: dto.responsibleDepartmentId,
      });
    }
    if (responsibleOr.length) {
      and.push({
        [Op.or]: responsibleOr,
      });
    }

    if (dto?.search) {
      const fuzzyLiteral = buildWorkEntityNameFuzzyLiteral(
        'name',
        dto.search,
        (v) => this.sequelize.escape(v),
      );
      if (fuzzyLiteral) {
        and.push(literal(fuzzyLiteral));
      }
    }

    if (!permissions.all && (typeId === 3 || typeId === 4)) {
      const divs = Array.from(permissions.divisions);
      const deps = Array.from(permissions.departments);
      if (divs.length === 0 && deps.length === 0) {
        return { count: 0, rows: [] };
      }
      const permissionsOr: any[] = [];
      if (divs.length) {
        permissionsOr.push({ responsibleDivisionId: { [Op.in]: divs } });
      }
      if (deps.length) {
        permissionsOr.push({ responsibleDepartmentId: { [Op.in]: deps } });
      }
      and.push({ [Op.or]: permissionsOr });
    }

    const whereOptions: any = { typeId };
    if (and.length) {
      whereOptions[Op.and] = and;
    }
    const { count, rows } = await WorkEntity.findAndCountAll({
      attributes: ['id', 'typeId', 'name'],
      where: whereOptions,
      order: [['name', 'ASC']],
      limit,
      offset,
      raw: true,
      transaction: tx,
    });

    return { count, rows: rows as TWorkEntityMinimalRow[] };
  }

  async findByIdsMinimal(
    ids: number[],
    tx?: Transaction,
  ): Promise<TWorkEntityMinimalRow[]> {
    const rows = await WorkEntity.findAll({
      attributes: ['id', 'typeId', 'name'],
      where: { id: { [Op.in]: ids } },
      order: [['name', 'ASC']],
      raw: true,
      transaction: tx,
    });
    return rows as TWorkEntityMinimalRow[];
  }

  async getResponsibleScope(
    responsibleDivisionId: number | null,
    responsibleDepartmentId: number | null,
    tx?: Transaction,
  ): Promise<{ divisionId: number | null; departmentIds: number[] }> {
    if (responsibleDivisionId != null) {
      const deps = await this.departmentRepository.getAllIds(
        responsibleDivisionId,
        tx,
      );
      return {
        divisionId: responsibleDivisionId,
        departmentIds: deps,
      };
    }
    if (responsibleDepartmentId != null) {
      const divs =
        await this.departmentRepository.findAllDivisionIdsForDepartments(
          [responsibleDepartmentId],
          tx,
        );
      const divisionId = divs[0] ?? null;

      return {
        divisionId,
        departmentIds: [responsibleDepartmentId],
      };
    }
    return { divisionId: -1, departmentIds: [] };
  }

  async existsByNameInResponsibleScope(
    name: string,
    divisionId: number,
    departmentIds: number[],
    excludedId?: number,
    tx?: Transaction,
  ) {
    const lowered = name.trim().toLowerCase();
    const orScope: any[] = [];
    if (divisionId != null) orScope.push({ responsibleDivisionId: divisionId });
    if (departmentIds.length) {
      orScope.push({ responsibleDepartmentId: { [Op.in]: departmentIds } });
    }
    if (!orScope.length) return false;

    const whereAnd: any[] = [
      where(fn('lower', col('name')), lowered),
      { [Op.or]: orScope },
      { typeId: { [Op.in]: [3, 4] } },
    ];
    if (excludedId != null) whereAnd.push({ id: { [Op.ne]: excludedId } });

    const row = await WorkEntity.findOne({
      attributes: ['id'],
      where: { [Op.and]: whereAnd },
      raw: true,
      transaction: tx,
    });
    return !!row;
  }
}
