import { User } from '@common/database/models/user.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { ERole } from '@modules/user-role/enums/role.enum';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { UserRole } from '@common/database/models/user-role.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { Division } from '@common/database/models/division.model';
import { Sequelize } from 'sequelize-typescript';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { Department } from '@common/database/models/department.model';
import {
  IUserByEmail,
  IUserByEmployeeId,
} from '@common/interfaces/user.interface';
import { GetUserDto } from '@modules/user/dto/get-user.dto';
import { Cluster } from '@common/database/models/cluster.model';
import { JobTitle } from '@common/database/models/job-title.model';
import { Subsidiary } from '@common/database/models/subsidiary.model';

@Injectable()
export class UserRepository extends PostgresAbstractRepository<User> {
  constructor(
    @InjectModel(User)
    private readonly userModel: typeof User,
    private readonly sequelize: Sequelize,
  ) {
    super(userModel);
  }

  async findAllByEmails(emails: string[]) {
    return (await this.userModel.findAll({
      where: {
        email: {
          [Op.in]: emails,
        },
      },
      attributes: ['id', 'email'],
    })) as IUserByEmail[];
  }

  async findAllByIds(ids: number[]) {
    return this.userModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
    });
  }

  async getBaseDataByIds(ids: number[]) {
    return this.userModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
      attributes: ['id', 'email', 'firstName', 'lastName'],
    });
  }

  /** For OP comment author display (isDeactivated). */
  async findCommentAuthorFieldsByIds(ids: number[]) {
    if (!ids.length) {
      return [];
    }
    return this.userModel.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
      attributes: ['id', 'firstName', 'lastName', 'isActive'],
    });
  }

  async findOneByEmail(data: { email: string; include?: object[] }) {
    return this.userModel.findOne({
      where: { email: data.email },
      include: data.include ? data.include : [],
    });
  }

  /** Lightweight load for audit `actorRoles` when session user has no roles graph. */
  async findByIdWithRoleEnums(
    id: number,
    transaction?: Transaction,
  ): Promise<User | null> {
    return this.userModel.findByPk(id, {
      transaction,
      include: [
        {
          model: UserRole,
          as: 'roles',
          attributes: ['role'],
          required: false,
        },
      ],
    });
  }

  async existsByEmail(email: string): Promise<boolean> {
    const rows = await this.sequelize.query<{ one: number }>(
      `SELECT 1 AS one FROM "user" WHERE email ILIKE :email LIMIT 1`,
      { type: QueryTypes.SELECT, replacements: { email } },
    );

    return rows.length > 0;
  }

  async findOneByEmployeeId(employeeId: string) {
    return this.userModel.findOne({
      where: { employeeId },
    });
  }

  async getUserWithAssignedRoles(
    id: number | { id: number },
    transaction?: Transaction,
  ) {
    const userId = typeof id === 'number' ? id : id.id;
    return this.userModel.findAll({
      where: { id: userId },
      include: [
        {
          model: UserRole,
          as: 'roles',
          include: [
            {
              model: RoleAssignment,
              as: 'roleAssignments',
              required: true,
              include: [
                {
                  model: Division,
                  as: 'division',
                  required: false,
                  where: Sequelize.literal(
                    `"roles->roleAssignments"."entityType" = '${EUserAssignment.DIVISION}'`,
                  ),
                  include: [
                    {
                      model: Department,
                      as: 'departments',
                      required: false,
                    },
                  ],
                },
                {
                  model: Department,
                  as: 'department',
                  required: false,
                  where: Sequelize.literal(
                    `"roles->roleAssignments"."entityType" = '${EUserAssignment.DEPARTMENT}'`,
                  ),
                },
                {
                  model: Cluster,
                  as: 'cluster',
                  required: false,
                  where: Sequelize.literal(
                    `"roles->roleAssignments"."entityType" = '${EUserAssignment.CLUSTER}'`,
                  ),
                  include: [
                    {
                      model: Division,
                      as: 'divisions',
                      required: false,
                      include: [
                        {
                          model: Department,
                          as: 'departments',
                          required: false,
                        },
                      ],
                    },
                    {
                      model: Department,
                      as: 'departments',
                      required: false,
                    },
                  ],
                },
                {
                  model: Subsidiary,
                  as: 'subsidiary',
                  required: false,
                  where: Sequelize.literal(
                    `"roles->roleAssignments"."entityType" = '${EUserAssignment.SUBSIDIARY}'`,
                  ),
                },
              ],
            },
          ],
        },
        {
          model: JobTitle,
          as: 'jobTitle',
          required: false,
        },
      ],
      transaction,
    });
  }

  async findAllByEmployeeId(
    employeeIds: string[],
  ): Promise<IUserByEmployeeId[]> {
    return (await this.userModel.findAll({
      where: {
        employeeId: {
          [Op.in]: employeeIds,
        },
      },
      attributes: ['id', 'employeeId'],
    })) as IUserByEmployeeId[];
  }

  async getUserNameById(id: number, transaction?: Transaction) {
    return this.userModel.findOne({
      where: { id },
      attributes: ['firstName', 'lastName', 'id'],
      transaction,
    });
  }

  async getUserByRoleAndAssignment(
    entityId: number,
    entityType: EUserAssignment,
    role: ERole,
    transaction?: Transaction,
  ) {
    return this.userModel.findOne({
      include: [
        {
          model: UserRole,
          required: true,
          where: { role },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId, entityType },
            },
          ],
        },
      ],
      transaction,
    });
  }

  async findTierShortNameByAssignment(id: number | { id: number }) {
    const userId = typeof id === 'number' ? id : id.id;

    const users = await this.userModel.findAll({
      where: { id: userId },
      include: [
        {
          model: UserRole,
          as: 'roles',
          include: [
            {
              model: RoleAssignment,
              as: 'roleAssignments',
              required: true,
              include: [
                { model: Cluster, as: 'cluster', required: false },
                { model: Division, as: 'division', required: false },
                { model: Department, as: 'department', required: false },
              ],
            },
          ],
        },
      ],
    });

    return users.map((user) => {
      // Iterate over user roles and find main assignments
      const mainAssignments = user.roles
        .map((role) => {
          return role.roleAssignments
            .filter((ra) => ra.isMainAssignment)
            .map((ra) => {
              // Check if the main assignment belongs to any of these entities
              if (ra.entityType === 'cluster' && ra.cluster) {
                return ra.cluster.shortName;
              } else if (ra.entityType === 'division' && ra.division) {
                return ra.division.shortName;
              } else if (ra.entityType === 'department' && ra.department) {
                return ra.department.shortName;
              }
              return null;
            })
            .filter(Boolean);
        })
        .flat();

      return mainAssignments;
    });
  }

  async getUsersByAssignment(
    entityId: number,
    entityType: EUserAssignment,
    transaction?: Transaction,
  ) {
    return this.userModel.findAll({
      include: [
        {
          model: UserRole,
          required: true,
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId, entityType },
            },
          ],
        },
      ],
      transaction,
    });
  }

  async getAssignmentByUserId(
    userId: number,
  ): Promise<{ entityType: EUserAssignment; entityId: number }> {
    //get entityType and entityId for user
    const user = await this.userModel.findOne({
      where: { id: userId },
      include: [
        {
          model: UserRole,
          as: 'roles',
          include: [
            {
              model: RoleAssignment,
              as: 'roleAssignments',
              required: true,
              attributes: ['entityType', 'entityId', 'isMainAssignment'],
            },
          ],
        },
      ],
    });
    if (!user || !user.roles || user.roles.length === 0) {
      throw new Error(`User with ID ${userId} has no roles or assignments.`);
    }
    const roleAssignments = user.roles.flatMap((role) => role.roleAssignments);
    if (roleAssignments.length === 0) {
      throw new Error(`User with ID ${userId} has no role assignments.`);
    }
    // select row where isMainAssignment = true
    const mainAssignment = roleAssignments.find(
      (assignment) => assignment.isMainAssignment,
    );
    if (!mainAssignment) {
      throw new Error(`User with ID ${userId} has no main role assignment.`);
    }
    return {
      entityType: mainAssignment.entityType as EUserAssignment,
      entityId: mainAssignment.entityId,
    };
  }

  async findAndCountAllUsers(
    data: GetUserDto,
    transaction?: Transaction,
  ): Promise<{ rows: User[]; count: number }> {
    const { isActive, search, sortEntityType, roles, job_titles } = data;

    const { where, fn, col, literal } = Sequelize;

    const andConditions: WhereOptions[] = [];

    // Search filter
    if (search) {
      const pattern = `%${search.trim()}%`;
      const fullNameForward = literal(
        `"User"."firstName" || ' ' || "User"."lastName"`,
      );
      const fullNameReversed = literal(
        `"User"."lastName" || ' ' || "User"."firstName"`,
      );

      const searchFields = data.searchByNameOnly
        ? [
            { firstName: { [Op.iLike]: pattern } },
            { lastName: { [Op.iLike]: pattern } },
            where(fullNameForward, { [Op.iLike]: pattern }),
            where(fullNameReversed, { [Op.iLike]: pattern }),
          ]
        : [
            { firstName: { [Op.iLike]: pattern } },
            { lastName: { [Op.iLike]: pattern } },
            { email: { [Op.iLike]: pattern } },
            { employeeId: { [Op.iLike]: pattern } },
            where(fullNameForward, { [Op.iLike]: pattern }),
            where(fullNameReversed, { [Op.iLike]: pattern }),
          ];
      andConditions.push({ [Op.or]: searchFields });
    }

    // Role filter
    if (Array.isArray(roles) && roles.length > 0) {
      andConditions.push(
        literal(`EXISTS (
          SELECT 1
          FROM user_role ur
          WHERE ur."userId" = "User"."id"
            AND ur.role IN (${roles.map((r) => `'${r}'`).join(',')})
        )`),
      );
    }

    // Job title filter
    if (Array.isArray(job_titles) && job_titles.length > 0) {
      andConditions.push(
        literal(`EXISTS (
          SELECT 1
          FROM job_title jt
          WHERE jt.id = "User"."jobTitleId"
            AND jt.id IN (${job_titles.join(',')})
        )`),
      );
    }

    const order: any[] = [];
    if (sortEntityType) {
      order.push([
        { model: UserRole, as: 'roles' },
        { model: RoleAssignment, as: 'roleAssignments' },
        'entityType',
        'ASC',
      ]);
    }

    const isActiveFilter =
      isActive === true || isActive === false ? isActive : true;

    const baseWhere: any = { isActive: isActiveFilter };
    if (andConditions.length > 0) {
      baseWhere[Op.or] = andConditions;
    }

    return this.userModel.findAndCountAll({
      where: baseWhere,
      distinct: true,
      subQuery: false,
      transaction,
      include: [
        {
          model: UserRole,
          as: 'roles',
          required: false,
          include: [
            {
              model: RoleAssignment,
              required: false,
              as: 'roleAssignments',
              include: [
                { model: Department, as: 'department' },
                { model: Division, as: 'division' },
                Cluster,
                { model: Subsidiary, as: 'subsidiary' },
              ],
            },
          ],
        },
        {
          model: JobTitle,
          as: 'jobTitle',
          required: false,
        },
      ],
    });
  }

  async getExecutive(clusterId: number, transaction?: Transaction) {
    return this.userModel.findOne({
      include: [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.EXECUTIVE },
          include: [
            {
              model: RoleAssignment,
              where: {
                entityId: clusterId,
                entityType: EUserAssignment.CLUSTER,
              },
              required: true,
            },
          ],
        },
      ],
      transaction,
    });
  }

  async getDelegatedAuthority(clusterId: number, transaction?: Transaction) {
    return this.userModel.findOne({
      include: [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.DELEGATED_AUTHORITY },
          include: [
            {
              model: RoleAssignment,
              where: {
                entityId: clusterId,
                entityType: EUserAssignment.CLUSTER,
              },
              required: true,
            },
          ],
        },
      ],
      transaction,
    });
  }

  async findAllPlatformAdmins(transaction?: Transaction) {
    return this.userModel.findAll({
      include: [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.PLATFORM_ADMINISTRATOR },
        },
      ],
      transaction,
    });
  }
}
