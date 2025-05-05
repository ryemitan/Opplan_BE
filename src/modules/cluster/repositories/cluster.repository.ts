import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Cluster } from '@common/database/models/cluster.model';
import { Op, QueryTypes, Transaction } from 'sequelize';
import { IClusterByShortName } from '@common/interfaces/cluster.interface';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { Sequelize } from 'sequelize-typescript';
import { TClusterResponse } from '@common/types/cluster.types';
import { count } from 'console';
import { number, string } from 'joi';
import { async } from 'rxjs';
import transaction from 'sequelize/types/transaction';

@Injectable()
export class ClusterRepository extends PostgresAbstractRepository<Cluster> {
  constructor(
    @InjectModel(Cluster) private readonly clusterModel: typeof Cluster,
    private readonly sequelize: Sequelize,
  ) {
    super(clusterModel);
  }

  async findAndCountAllClusters(data: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<{ rows: TClusterResponse[]; count: number }> {
    const { page = 1, limit = 10, search } = data;
    const offset = (page - 1) * limit;

    const replacements: any = {
      limit,
      offset,
      search: `%${search || ''}%`,
    };

    const baseQuery = `
        FROM public.cluster c
    
        LEFT JOIN LATERAL (
          SELECT json_agg(jsonb_build_object(
            'id', u.id,
            'firstName', u."firstName",
            'lastName', u."lastName"
          )) AS executives
          FROM public.role_assignment ra
          JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'executive'
          JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
          WHERE ra."entityId" = c.id AND ra."entityType" = 'cluster'
        ) execs ON true
    
        LEFT JOIN LATERAL (
          SELECT json_agg(jsonb_build_object(
            'id', u.id,
            'firstName', u."firstName",
            'lastName', u."lastName"
          )) AS personal_assistants
          FROM public.role_assignment ra
          JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'personal_assistant'
          JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
          WHERE ra."entityId" = c.id AND ra."entityType" = 'cluster'
        ) pas ON true
    
        LEFT JOIN LATERAL (
          SELECT json_agg(jsonb_build_object(
            'id', u.id,
            'firstName', u."firstName",
            'lastName', u."lastName"
          )) AS special_assistants
          FROM public.role_assignment ra
          JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'special_assistant'
          JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
          WHERE ra."entityId" = c.id AND ra."entityType" = 'cluster'
        ) sas ON true
    
        LEFT JOIN LATERAL (
          SELECT json_agg(jsonb_build_object(
            'id', u.id,
            'firstName', u."firstName",
            'lastName', u."lastName"
          )) AS delegated_authorities
          FROM public.role_assignment ra
          JOIN public.user_role ur ON ur.id = ra."roleId" AND ur.role = 'delegated_authority'
          JOIN public."user" u ON u.id = ur."userId" AND u."isActive" = true
          WHERE ra."entityId" = c.id AND ra."entityType" = 'cluster'
        ) das ON true
    
        LEFT JOIN LATERAL (
          SELECT json_agg(jsonb_build_object(
            'id', d.id,
            'shortName', d."shortName",
            'fullName', d."fullName",
            'type', d."type",
            'divisionId', d."divisionId",
            'hasAnOpPlan', d."hasAnOpPlan",
            'canHasAnOpPlan', d."canHasAnOpPlan"
          )) AS departments
          FROM public.department d
          WHERE d."clusterId" = c.id
        ) depts ON true
    
        LEFT JOIN LATERAL (
          SELECT json_agg(jsonb_build_object(
            'id', d.id,
            'shortName', d."shortName",
            'fullName', d."fullName",
            'hasAnOpPlan', d."hasAnOpPlan",
            'canHasAnOpPlan', d."canHasAnOpPlan"
          )) AS divisions
          FROM public.division d
          WHERE d."clusterId" = c.id
        ) divs ON true
       WHERE (
          :search IS NULL OR 
          c."shortName" ILIKE :search OR 
          c."fullName" ILIKE :search OR
          EXISTS (
            SELECT 1
            FROM public.role_assignment ra
            JOIN public.user_role ur ON ur.id = ra."roleId"
            JOIN public."user" u ON u.id = ur."userId"
            WHERE ra."entityId" = c.id
              AND ra."entityType" = 'cluster'
              AND u."isActive" = true
              AND (
                CONCAT(u."firstName", ' ', u."lastName") ILIKE :search OR
                u."firstName" ILIKE :search OR
                u."lastName" ILIKE :search
              )
          )
        )      
      `;

    const dataQuery = `
        SELECT
          c."id",
          c."shortName",
          c."fullName",
          execs.executives AS "Executives",
          pas.personal_assistants AS "PersonalAssistants",
          sas.special_assistants AS "SpecialAssistants",
          das.delegated_authorities AS "DelegatedAuthorities",
          depts.departments AS "Departments",
          divs.divisions AS "Divisions"
        ${baseQuery}
        ORDER BY c."createdAt" DESC
        LIMIT :limit OFFSET :offset
      `;

    const countQuery = `SELECT COUNT(*) AS "count" ${baseQuery}`;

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

    const count = (countResult[0] as { count: number }).count || 0;

    return {
      count,
      rows: rows as TClusterResponse[],
    };
  }

  async findAllByShortNames(
    shortNames: string[],
    transaction: Transaction,
  ): Promise<IClusterByShortName[]> {
    return (await this.clusterModel.findAll({
      where: {
        shortName: {
          [Op.in]: shortNames,
        },
      },
      attributes: ['id', 'shortName'],
      transaction,
    })) as IClusterByShortName[];
  }

  async getClusterWithRelations(id: number, transaction?: Transaction) {
    return this.clusterModel.findOne({
      where: { id },
      include: [
        {
          model: Division,
          as: 'divisions',
          required: false,
        },
        {
          model: Department,
          as: 'departments',
          required: false,
        },
      ],
      transaction,
    });
  }
}
