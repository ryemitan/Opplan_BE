import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Department } from '@common/database/models/department.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { Unit } from '@common/database/models/unit.model';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { WorkProgramToDepartment } from '@common/database/models/work-programs-to-departments.model';
import { WorkProgramToDivision } from '@common/database/models/work-programs-to-divisions.model';
import { ObjectiveToDepartment } from '@common/database/models/objectives-to-departments.model';
import { ObjectiveToDivision } from '@common/database/models/objectives-to-divisions.model';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ERole } from '@modules/user-role/enums/role.enum';

export interface IEntityRoleAssignment {
  userId: number;
  role: ERole;
}

/**
 * AOP-4875 — the raw, transactional table moves that a Department <-> Division
 * conversion performs. Query logic for the many junction/FK tables the flow
 * touches is centralised here (rather than spread across each owning module),
 * so the orchestration in `EntityConversionService` stays readable. Every
 * method threads the caller's `transaction`.
 */
@Injectable()
export class EntityConversionRepository {
  constructor(
    @InjectModel(Department)
    private readonly departmentModel: typeof Department,
    @InjectModel(RoleAssignment)
    private readonly roleAssignmentModel: typeof RoleAssignment,
    @InjectModel(Unit) private readonly unitModel: typeof Unit,
    @InjectModel(WorkEntity)
    private readonly workEntityModel: typeof WorkEntity,
    @InjectModel(WorkProgramToDepartment)
    private readonly workProgramToDepartmentModel: typeof WorkProgramToDepartment,
    @InjectModel(WorkProgramToDivision)
    private readonly workProgramToDivisionModel: typeof WorkProgramToDivision,
    @InjectModel(ObjectiveToDepartment)
    private readonly objectiveToDepartmentModel: typeof ObjectiveToDepartment,
    @InjectModel(ObjectiveToDivision)
    private readonly objectiveToDivisionModel: typeof ObjectiveToDivision,
  ) {}

  /**
   * Load the source department under a row-level lock so two concurrent
   * conversion attempts on the same entity serialize (the second sees the
   * archived flag set once the first commits).
   */
  async lockDepartmentForUpdate(
    id: number,
    transaction: Transaction,
  ): Promise<Department | null> {
    return this.departmentModel.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
  }

  /** Distinct (userId, role) pairs assigned to an org entity. */
  async getEntityRoleAssignments(
    entityId: number,
    entityType: EUserAssignment,
    transaction: Transaction,
  ): Promise<IEntityRoleAssignment[]> {
    const assignments = await this.roleAssignmentModel.findAll({
      where: { entityId, entityType },
      include: [{ model: UserRole, as: 'userRole', required: true }],
      transaction,
    });

    return assignments.map((assignment) => ({
      userId: assignment.userRole.userId,
      role: assignment.userRole.role,
    }));
  }

  /** Re-home every unit of the department onto the division. */
  async moveUnitsToDivision(
    departmentId: number,
    divisionId: number,
    transaction: Transaction,
  ): Promise<void> {
    await this.unitModel.update(
      { departmentId: null, divisionId } as unknown as Partial<Unit>,
      { where: { departmentId }, transaction },
    );
  }

  /** Re-point every work entity whose responsible is the department. */
  async moveWorkEntitiesToDivision(
    departmentId: number,
    divisionId: number,
    transaction: Transaction,
  ): Promise<void> {
    await this.workEntityModel.update(
      { responsibleDepartmentId: null, responsibleDivisionId: divisionId },
      { where: { responsibleDepartmentId: departmentId }, transaction },
    );
  }

  /** Move work-programme junction rows from the department to the division. */
  async moveWorkProgramsToDivision(
    departmentId: number,
    divisionId: number,
    transaction: Transaction,
  ): Promise<void> {
    const links = await this.workProgramToDepartmentModel.findAll({
      where: { departmentId },
      transaction,
    });

    if (links.length) {
      await this.workProgramToDivisionModel.bulkCreate(
        links.map((link) => ({
          workProgramId: link.workProgramId,
          divisionId,
        })),
        { transaction, ignoreDuplicates: true },
      );
      await this.workProgramToDepartmentModel.destroy({
        where: { departmentId },
        transaction,
      });
    }
  }

  /**
   * Move the department's objective junction rows to the division. Per BA
   * (28 Jul 2026) the objectives themselves stay unchanged — tier ids and
   * `objectives_edges` are NOT touched; only ownership moves so the successor
   * division holds them. Objective content is preserved as historical.
   */
  async moveObjectivesToDivision(
    departmentId: number,
    divisionId: number,
    transaction: Transaction,
  ): Promise<void> {
    const links = await this.objectiveToDepartmentModel.findAll({
      where: { departmentId },
      attributes: ['objectiveId'],
      transaction,
    });
    if (!links.length) {
      return;
    }

    await this.objectiveToDivisionModel.bulkCreate(
      links.map((link) => ({ objectiveId: link.objectiveId, divisionId })),
      { transaction, ignoreDuplicates: true },
    );
    await this.objectiveToDepartmentModel.destroy({
      where: { departmentId },
      transaction,
    });
  }

  /** Freeze the source department and link it to its successor division. */
  async archiveDepartment(
    departmentId: number,
    convertedToDivisionId: number,
    transaction: Transaction,
  ): Promise<void> {
    await this.departmentModel.update(
      { isArchived: true, archivedAt: new Date(), convertedToDivisionId },
      { where: { id: departmentId }, transaction },
    );
  }
}
