import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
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
import { IArchivedRoleSnapshot } from '@common/interfaces/department.interface';

export interface IEntityRoleAssignment {
  userId: number;
  role: ERole;
}

/**
 * AOP-6910 — archive provenance written alongside the archive flags. Both parts
 * are optional so a caller without a session user still archives cleanly (the
 * columns are nullable and there is no backfill for pre-existing rows).
 */
export interface IArchiveProvenance {
  archivedById?: number | null;
  archivedRoleSnapshot?: IArchivedRoleSnapshot[] | null;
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
    @InjectModel(Division)
    private readonly divisionModel: typeof Division,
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

  /**
   * Freeze the source department, link it to its successor division and record
   * the archive provenance (AOP-6910 AC 12.d / 12.g): who archived it and the
   * personnel roles as they stood *before* the remap moved them to the division.
   */
  async archiveDepartment(
    departmentId: number,
    convertedToDivisionId: number,
    transaction: Transaction,
    provenance: IArchiveProvenance = {},
  ): Promise<void> {
    await this.departmentModel.update(
      {
        isArchived: true,
        archivedAt: new Date(),
        convertedToDivisionId,
        archivedById: provenance.archivedById ?? null,
        archivedRoleSnapshot: provenance.archivedRoleSnapshot ?? null,
      },
      { where: { id: departmentId }, transaction },
    );
  }

  // Downgrade direction (AOP-4875 P5): Division -> Department

  /** Row-lock the source division — mirrors `lockDepartmentForUpdate`. */
  async lockDivisionForUpdate(
    id: number,
    transaction: Transaction,
  ): Promise<Division | null> {
    return this.divisionModel.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
  }

  /**
   * Live reporting departments still attached to the division. Archived rows
   * keep their historical `divisionId` (they are frozen predecessors), so they
   * must NOT block a demotion — only active children do.
   */
  async countActiveChildDepartments(
    divisionId: number,
    transaction: Transaction,
  ): Promise<number> {
    return this.departmentModel.count({
      where: { divisionId, isArchived: false },
      transaction,
    });
  }

  /** Re-home every unit of the division onto the department. */
  async moveUnitsToDepartment(
    divisionId: number,
    departmentId: number,
    transaction: Transaction,
  ): Promise<void> {
    await this.unitModel.update(
      { divisionId: null, departmentId } as unknown as Partial<Unit>,
      { where: { divisionId }, transaction },
    );
  }

  /** Re-point every work entity whose responsible is the division. */
  async moveWorkEntitiesToDepartment(
    divisionId: number,
    departmentId: number,
    transaction: Transaction,
  ): Promise<void> {
    await this.workEntityModel.update(
      { responsibleDivisionId: null, responsibleDepartmentId: departmentId },
      { where: { responsibleDivisionId: divisionId }, transaction },
    );
  }

  /** Move work-programme junction rows from the division to the department. */
  async moveWorkProgramsToDepartment(
    divisionId: number,
    departmentId: number,
    transaction: Transaction,
  ): Promise<void> {
    const links = await this.workProgramToDivisionModel.findAll({
      where: { divisionId },
      transaction,
    });

    if (links.length) {
      await this.workProgramToDepartmentModel.bulkCreate(
        links.map((link) => ({
          workProgramId: link.workProgramId,
          departmentId,
        })),
        { transaction, ignoreDuplicates: true },
      );
      await this.workProgramToDivisionModel.destroy({
        where: { divisionId },
        transaction,
      });
    }
  }

  /**
   * Move the division's objective junction rows to the department. Same BA
   * rule as the upgrade (28 Jul 2026): objectives stay unchanged — tier ids
   * and `objectives_edges` are NOT touched; only ownership moves.
   */
  async moveObjectivesToDepartment(
    divisionId: number,
    departmentId: number,
    transaction: Transaction,
  ): Promise<void> {
    const links = await this.objectiveToDivisionModel.findAll({
      where: { divisionId },
      attributes: ['objectiveId'],
      transaction,
    });
    if (!links.length) {
      return;
    }

    await this.objectiveToDepartmentModel.bulkCreate(
      links.map((link) => ({ objectiveId: link.objectiveId, departmentId })),
      { transaction, ignoreDuplicates: true },
    );
    await this.objectiveToDivisionModel.destroy({
      where: { divisionId },
      transaction,
    });
  }

  /**
   * Freeze the source division, link it to its successor department and record
   * the archive provenance (AOP-7082 AC 12.d / 12.g): who archived it and the
   * personnel roles as they stood *before* the remap moved them to the
   * department. Mirrors `archiveDepartment`.
   */
  async archiveDivision(
    divisionId: number,
    convertedToDepartmentId: number,
    transaction: Transaction,
    provenance: IArchiveProvenance = {},
  ): Promise<void> {
    await this.divisionModel.update(
      {
        isArchived: true,
        archivedAt: new Date(),
        convertedToDepartmentId,
        archivedById: provenance.archivedById ?? null,
        archivedRoleSnapshot: provenance.archivedRoleSnapshot ?? null,
      },
      { where: { id: divisionId }, transaction },
    );
  }
}
