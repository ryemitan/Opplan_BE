import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Division } from '@common/database/models/division.model';
import { Op, QueryTypes, Transaction } from 'sequelize';
import {
  IDivisionByShortName,
  IGetDivisionOPPlanColumnResponse,
} from '@common/interfaces/division.interface';
import { Department } from '@common/database/models/department.model';
import { Sequelize } from 'sequelize-typescript';
import { DIVISION_RELATIONS } from '@modules/division/constants/constants';

@Injectable()
export class DivisionRepository extends PostgresAbstractRepository<Division> {
  constructor(
    @InjectModel(Division) private readonly divisionModel: typeof Division,
    private sequelize: Sequelize,
  ) {
    super(divisionModel);
  }

  async findByShortNames(
    shortNamesArr: string[],
    transaction?: Transaction,
  ): Promise<IDivisionByShortName[]> {
    return (await this.divisionModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNamesArr,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as IDivisionByShortName[];
  }

  async getDivisionWithRelations(id: number, transaction?: Transaction) {
    return this.divisionModel.findOne({
      where: { id },
      include: [
        {
          model: Department,
          as: 'departments',
          required: false,
        },
      ],
      transaction,
    });
  }

  async updateHasAnOpPlanColumn(
    id: number,
    hasAnOpPlan = true,
    transaction?: Transaction,
  ) {
    await this.divisionModel.update(
      {
        hasAnOpPlan,
      },
      {
        where: {
          id,
        },
        transaction,
      },
    );
  }

  async getHasAnOpPlanColumn(
    id: number,
  ): Promise<IGetDivisionOPPlanColumnResponse> {
    return (await this.divisionModel.findOne({
      where: {
        id,
      },
      attributes: ['hasAnOpPlan', 'canHasAnOpPlan'],
      include: [
        {
          model: Department,
          as: 'departments',
          required: false,
          attributes: ['id'],
        },
      ],
    })) as IGetDivisionOPPlanColumnResponse;
  }

  async findAllDepartmentIdsForDivisions(
    divisionIds: number[],
  ): Promise<number[]> {
    const result: { departmentId: number }[] = await this.sequelize.query(
      `select d.id as "departmentId" from division right join department d on division.id = d."divisionId" where division.id in (${divisionIds.join(', ')})`,
      { type: QueryTypes.SELECT },
    );

    return result.map((item) => item.departmentId);
  }

  async countByIds(ids: number[]): Promise<number> {
    return await this.divisionModel.count({
      where: { id: { [Op.in]: ids } },
    });
  }

  async findAndCountAllDivisions(data: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<{ rows: any[]; count: number }> {
    const { page = 1, limit = 10, search } = data;
    const offset = (page - 1) * limit;

    const replacements: any = {
      limit,
      offset,
      search: `%${search || ''}%`,
    };

    const baseQuery = `
    FROM public.division d
    LEFT JOIN public.cluster c ON c.id = d."clusterId"
  
    LEFT JOIN LATERAL (
      SELECT json_agg(jsonb_build_object(
        'id', u.id,
        'firstName', u."firstName",
        'lastName', u."lastName"
      )) AS managing_directors
      FROM public.role_assignment ra
      JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'managing_director'
      JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
      WHERE ra."entityId" = d.id AND ra."entityType" = 'division'
    ) mds ON true
  
    LEFT JOIN LATERAL (
      SELECT json_agg(jsonb_build_object(
        'id', u.id,
        'firstName', u."firstName",
        'lastName', u."lastName"
      )) AS personal_assistants
      FROM public.role_assignment ra
      JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'personal_assistant'
      JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
      WHERE ra."entityId" = d.id AND ra."entityType" = 'division'
    ) pas ON true

    LEFT JOIN LATERAL (
    SELECT u.id AS "executiveId"
    FROM public.role_assignment ra
    JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'executive'
    JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
    WHERE ra."entityId" = c.id
      AND ra."entityType" = 'cluster'
      AND ra."isMainAssignment" = true
    LIMIT 1
  ) exec_main ON true

  LEFT JOIN LATERAL (
  SELECT json_agg(
    jsonb_build_object(
      'id', d.id,  -- Change div.id to d.id
      'shortName', d."shortName",
      'fullName', d."fullName",
      'hasAnOpPlan', d."hasAnOpPlan",
      'canHasAnOpPlan', d."canHasAnOpPlan",
      'clusterId', d."clusterId",
      'divisionId', d.id,
      'headOfDepartmentOrManagementUnitId', (
    SELECT u.id
    FROM public.role_assignment ra
    JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'head_of_department_or_management_unit'
    JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
    WHERE ra."entityId" = d.id  -- Change div.id to d.id
      AND ra."entityType" = 'department'
      AND ra."isMainAssignment" = true
    LIMIT 1
      )
    )
    ) AS departments
    FROM public.department d
    WHERE d."divisionId" = d.id  -- Change div.id to d.id
    ) deps ON true

    WHERE (
      :search IS NULL OR
      d."shortName" ILIKE :search OR
      d."fullName" ILIKE :search OR
      c."shortName" ILIKE :search OR
      c."fullName" ILIKE :search OR
      EXISTS (
        SELECT 1
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur.id = ra."roleId"
        JOIN public."user" u ON u.id = ur."userId"
        WHERE ra."entityId" = d.id
          AND ra."entityType" = 'division'
          AND u."isActive" = true
          AND (
            u."firstName" ILIKE :search OR
            u."lastName" ILIKE :search OR
            CONCAT(u."firstName", ' ', u."lastName") ILIKE :search
          )
      )
    )
  `;

    const dataQuery = `
    SELECT
      d."id",
      d."shortName",
      d."fullName",
      c."shortName" AS "clusterShortName",
      c."fullName" AS "clusterFullName",
      mds.managing_directors AS "managingDirectors",
      pas.personal_assistants AS "personalAssistants",
     jsonb_build_object(
      'id', c.id,
      'shortName', c."shortName",
      'fullName', c."fullName",
      'executiveId', exec_main."executiveId"
    ) AS "Cluster",
    deps.departments AS "Departments"
    ${baseQuery}
    ORDER BY d."createdAt" DESC
    LIMIT :limit OFFSET :offset
  `;

    const countQuery = `SELECT COUNT(*) AS count ${baseQuery}`;

    const [rows, countResult] = await Promise.all([
      this.sequelize.query(dataQuery, {
        replacements,
        type: QueryTypes.SELECT,
      }),
      this.sequelize.query(countQuery, {
        replacements,
        type: QueryTypes.SELECT,
      }),
    ]);

    const count = Number((countResult[0] as { count: string }).count) || 0;

    return {
      rows,
      count,
    };
  }

  async getAllIds(): Promise<number[]> {
    return (await this.divisionModel.findAll({ attributes: ['id'] })).map(
      (division) => division.id,
    );
  }
}
