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
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'executive'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_exec ON true
      LEFT JOIN LATERAL (
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'personal_assistant'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_pa ON true
      LEFT JOIN LATERAL (
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'special_assistant'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_sa ON true
      LEFT JOIN LATERAL (
        SELECT u.*
        FROM public.role_assignment ra
        JOIN public.user_role ur ON ur."id" = ra."roleId" AND ur."role" = 'delegated_authority'
        JOIN public."user" u ON u."id" = ur."userId" AND u."isActive" = true
        WHERE ra."entityId" = c."id" AND ra."entityType" = 'cluster'
      ) u_da ON true
      WHERE 
        (:search IS NULL OR 
         c."shortName" ILIKE :search OR 
         c."fullName" ILIKE :search OR 
         CONCAT(u_exec."firstName", ' ', u_exec."lastName") ILIKE :search OR
         CONCAT(u_pa."firstName", ' ', u_pa."lastName") ILIKE :search OR
         CONCAT(u_sa."firstName", ' ', u_sa."lastName") ILIKE :search OR
         CONCAT(u_da."firstName", ' ', u_da."lastName") ILIKE :search)
    `;

    const dataQuery = `
      SELECT
        c."id",
        c."shortName",
        c."fullName",
        CONCAT(u_exec."firstName", ' ', u_exec."lastName") AS "Executive",
        CONCAT(u_pa."firstName", ' ', u_pa."lastName") AS "PersonalAssistant",
        CONCAT(u_sa."firstName", ' ', u_sa."lastName") AS "SpecialAssistant",
        CONCAT(u_da."firstName", ' ', u_da."lastName") AS "DelegatedAuthority"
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

    const count = (countResult[0] as { count: number }).count || 0; // Ensure count is always a number

    return {
      rows: rows as TClusterResponse[],
      count,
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
