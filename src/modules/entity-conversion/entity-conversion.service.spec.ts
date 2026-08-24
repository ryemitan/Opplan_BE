import { Test } from '@nestjs/testing';
import {
  BadRequestException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { EntityConversionService } from './entity-conversion.service';
import { EntityConversionRepository } from './entity-conversion.repository';
import { DivisionRepository } from '@modules/division/division.repository';
import { DivisionService } from '@modules/division/division.service';
import { DepartmentRepository } from '@modules/department/department.repository';
import { DepartmentService } from '@modules/department/department.service';
import { ClusterService } from '@modules/cluster/cluster.service';
import { UserService } from '@modules/user/user.service';
import { UserRoleService } from '@modules/user-role/user-role.service';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EDepartmentType } from '@common/enums/department';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '@common/error-vocabularies/entity-conversion.error.vocabulary';
import { DEPARTMENT_ERROR_VOCABULARY } from '@common/error-vocabularies/department.error.vocabulary';
import { DIVISION_ERROR_VOCABULARY } from '@common/error-vocabularies/division.error.vocabulary';
import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';
import { ConvertDepartmentToDivisionDto } from './dto/convert-department-to-division.dto';
import { ConvertDivisionToDepartmentDto } from './dto/convert-division-to-department.dto';
import { CONVERSION_PREFLIGHT_EARLIEST_YEAR } from './utils/conversion-preflight.util';

const standaloneDepartment = () => ({
  id: 1,
  type: EDepartmentType.DEPARTMENT,
  isArchived: false,
  divisionId: null,
  clusterId: 5,
  shortName: 'DEP',
  fullName: 'Department Full Name',
  canHasAnOpPlan: true,
});

const activeDivision = () => ({
  id: 2,
  isArchived: false,
  clusterId: 5,
  shortName: 'DIV',
  fullName: 'Division Full Name',
  canHasAnOpPlan: true,
});

// AOP-6910: the upgrade endpoint now carries a body. `clusterId: 5` matches the
// fixture department's own cluster so the pre-existing create assertions hold.
const upgradeDto = (
  overrides: Partial<ConvertDepartmentToDivisionDto> = {},
): ConvertDepartmentToDivisionDto => ({ clusterId: 5, ...overrides });

/** Every year the missing-plans check looks at — i.e. no gaps, backstop passes. */
const fullyCoveredYears = (): number[] => {
  const years: number[] = [];
  for (
    let year = CONVERSION_PREFLIGHT_EARLIEST_YEAR;
    year <= new Date().getFullYear();
    year++
  ) {
    years.push(year);
  }
  return years;
};

describe('EntityConversionService', () => {
  let service: EntityConversionService;
  let conversionRepository: Record<string, jest.Mock>;
  let divisionRepository: Record<string, jest.Mock>;
  let divisionService: Record<string, jest.Mock>;
  let departmentRepository: Record<string, jest.Mock>;
  let departmentService: Record<string, jest.Mock>;
  let clusterService: Record<string, jest.Mock>;
  let userService: Record<string, jest.Mock>;
  let userRoleService: Record<string, jest.Mock>;
  let auditLogService: Record<string, jest.Mock>;
  let auditActorContext: Record<string, jest.Mock>;
  let operationPlanService: Record<string, jest.Mock>;
  let transaction: {
    commit: jest.Mock;
    rollback: jest.Mock;
    LOCK: { UPDATE: string };
  };

  beforeEach(async () => {
    transaction = {
      commit: jest.fn(),
      rollback: jest.fn(),
      LOCK: { UPDATE: 'UPDATE' },
    };

    const module = await Test.createTestingModule({
      providers: [
        EntityConversionService,
        {
          provide: Sequelize,
          useFactory: () => ({
            transaction: jest.fn().mockResolvedValue(transaction),
          }),
        },
        {
          provide: EntityConversionRepository,
          useFactory: () => ({
            lockDepartmentForUpdate: jest.fn(),
            getEntityRoleAssignments: jest.fn().mockResolvedValue([]),
            moveUnitsToDivision: jest.fn(),
            moveWorkEntitiesToDivision: jest.fn(),
            moveWorkProgramsToDivision: jest.fn(),
            moveObjectivesToDivision: jest.fn(),
            archiveDepartment: jest.fn(),
            lockDivisionForUpdate: jest.fn(),
            countActiveChildDepartments: jest.fn().mockResolvedValue(0),
            moveUnitsToDepartment: jest.fn(),
            moveWorkEntitiesToDepartment: jest.fn(),
            moveWorkProgramsToDepartment: jest.fn(),
            moveObjectivesToDepartment: jest.fn(),
            archiveDivision: jest.fn(),
          }),
        },
        {
          provide: DivisionRepository,
          useFactory: () => ({
            create: jest.fn().mockResolvedValue({ id: 100, clusterId: 5 }),
            findOne: jest.fn(),
          }),
        },
        {
          provide: DivisionService,
          useFactory: () => ({
            findById: jest.fn().mockResolvedValue({ id: 100 }),
          }),
        },
        {
          provide: DepartmentRepository,
          useFactory: () => ({
            create: jest.fn().mockResolvedValue({ id: 200 }),
            // AOP-6910: the upgrade preflight reads the source department here.
            findOne: jest.fn(),
          }),
        },
        {
          provide: DepartmentService,
          useFactory: () => ({
            findById: jest.fn().mockResolvedValue({ id: 200 }),
          }),
        },
        {
          provide: ClusterService,
          useFactory: () => ({
            findById: jest.fn().mockResolvedValue({ id: 7, shortName: 'CLU' }),
          }),
        },
        {
          provide: UserService,
          useFactory: () => ({
            addRolesAndAssignment: jest.fn(),
            findAllByIds: jest.fn().mockResolvedValue([]),
          }),
        },
        {
          provide: UserRoleService,
          useFactory: () => ({ removeRoleAssignment: jest.fn() }),
        },
        {
          provide: AuditLogService,
          useFactory: () => ({ logAction: jest.fn(), logCreate: jest.fn() }),
        },
        {
          provide: AuditActorContextService,
          useFactory: () => ({ forUser: jest.fn().mockResolvedValue(null) }),
        },
        {
          provide: OperationPlanService,
          useFactory: () => ({
            assertEntityConvertible: jest.fn().mockResolvedValue(undefined),
            // AOP-6910: the fixture department has `canHasAnOpPlan: true`, so the
            // convert-time missing-years backstop runs on every upgrade path.
            // Default to a fully covered window so only the tests that opt in
            // exercise the 282 branch.
            getOpPlanYearsAcrossConversionChain: jest
              .fn()
              .mockResolvedValue(fullyCoveredYears()),
          }),
        },
        {
          provide: AppLogger,
          useFactory: () => ({ error: jest.fn(), log: jest.fn() }),
        },
      ],
    }).compile();

    service = module.get(EntityConversionService);
    conversionRepository = module.get(EntityConversionRepository);
    divisionRepository = module.get(DivisionRepository);
    divisionService = module.get(DivisionService);
    departmentRepository = module.get(DepartmentRepository);
    departmentService = module.get(DepartmentService);
    clusterService = module.get(ClusterService);
    userService = module.get(UserService);
    userRoleService = module.get(UserRoleService);
    auditLogService = module.get(AuditLogService);
    auditActorContext = module.get(AuditActorContextService);
    operationPlanService = module.get(OperationPlanService);
  });

  const expectVocabulary = async (
    promise: Promise<unknown>,
    vocabulary: unknown,
  ) => {
    const error = (await promise.catch((e) => e)) as HttpException;
    expect(error.getResponse()).toEqual(vocabulary);
  };

  it('throws when the source department is not found', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(null);

    await expectVocabulary(
      service.convertDepartmentToDivision(1, upgradeDto()),
      DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
    );
    expect(divisionRepository.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalled();
  });

  // AOP-6910 AC 1.d — a Management Unit is now a valid upgrade source.
  it('converts a Management Unit to a Division', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue({
      ...standaloneDepartment(),
      type: EDepartmentType.MANAGEMENT_UNIT,
      shortName: 'MGU',
    });
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 1, role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT },
    ]);

    const result = await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(divisionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ shortName: 'MGU' }),
      transaction,
    );
    // The combined HoD/MU role maps through UPGRADE_ROLE_MAP unchanged.
    expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
      [1],
      ERole.MANAGING_DIRECTOR,
      EUserAssignment.DIVISION,
      100,
      transaction,
    );
    expect(transaction.commit).toHaveBeenCalled();
    expect(result).toEqual({ id: 100 });
  });

  it('rejects a non-convertible source type', async () => {
    // Only Department / Management Unit are convertible; the guard stays as a
    // defence against an unrecognised `type` reaching the flow.
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue({
      ...standaloneDepartment(),
      type: 'Subsidiary' as EDepartmentType,
    });

    await expectVocabulary(
      service.convertDepartmentToDivision(1, upgradeDto()),
      ENTITY_CONVERSION_ERROR_VOCABULARY.SOURCE_ENTITY_NOT_CONVERTIBLE,
    );
    expect(divisionRepository.create).not.toHaveBeenCalled();
  });

  // AOP-6910 AC 2.b/3.a — the upgrade opts into the all-years scan. The flag is
  // threaded (not hardcoded inside assertEntityConvertible) because the P5
  // demotion shares that method and must keep the current-or-future rule.
  it('widens the approval gate to past years for an upgrade', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(operationPlanService.assertEntityConvertible).toHaveBeenCalledWith(
      EOperationPlanEntityType.DEPARTMENT,
      1,
      true,
    );
  });

  // AOP-6910 AC 4.a backstop.
  it('blocks the upgrade when OP-plan years are missing and unacknowledged', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    // 2024 covered, everything after it missing.
    operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue([
      CONVERSION_PREFLIGHT_EARLIEST_YEAR,
    ]);

    const error = (await service
      .convertDepartmentToDivision(1, upgradeDto())
      .catch((e) => e)) as HttpException;

    // The missing years ride along so the FE can render them without a second call.
    expect(error.getResponse()).toMatchObject({
      error_code:
        ENTITY_CONVERSION_ERROR_VOCABULARY
          .MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED.error_code,
      missingYears: expect.arrayContaining([
        CONVERSION_PREFLIGHT_EARLIEST_YEAR + 1,
      ]),
    });
    expect(divisionRepository.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalled();
  });

  it('proceeds with missing years once acknowledged', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    // Owns plans WITH a gap — the exact state the backstop rejects when
    // unacknowledged, so this proves the acknowledgement is what lets it past.
    operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue([
      CONVERSION_PREFLIGHT_EARLIEST_YEAR,
    ]);

    await service.convertDepartmentToDivision(
      1,
      upgradeDto({ acknowledgeMissingPlans: true }),
      { id: 9 } as never,
    );

    expect(transaction.commit).toHaveBeenCalled();
  });

  it('skips the missing-years check for a contributing department', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue({
      ...standaloneDepartment(),
      canHasAnOpPlan: false,
    });

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    // Toggle off ⇒ AC 4.a.i short-circuits, so the years read never happens.
    expect(
      operationPlanService.getOpPlanYearsAcrossConversionChain,
    ).not.toHaveBeenCalled();
    expect(transaction.commit).toHaveBeenCalled();
  });

  // AC 4.a.ii — a toggle-on department that has never planned has no history for
  // a gap to exist in, so it upgrades without an acknowledgement.
  it('skips the missing-years check for a department with no plans at all', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
      [],
    );

    await service.convertDepartmentToDivision(
      1,
      upgradeDto({ acknowledgeMissingPlans: false }),
      { id: 9 } as never,
    );

    expect(transaction.commit).toHaveBeenCalled();
  });

  it('counts years held by an archived conversion predecessor', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    // The chain-aware read is what supplies these — a flat per-entity read on a
    // demoted-then-promoted department would return [] and 282 spuriously.
    operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
      fullyCoveredYears(),
    );

    await service.convertDepartmentToDivision(
      1,
      upgradeDto({ acknowledgeMissingPlans: false }),
      { id: 9 } as never,
    );

    expect(
      operationPlanService.getOpPlanYearsAcrossConversionChain,
    ).toHaveBeenCalledWith(EOperationPlanEntityType.DEPARTMENT, 1);
    expect(transaction.commit).toHaveBeenCalled();
  });

  it('aborts when the source carries a role outside the conversion map', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 3, role: ERole.EXECUTIVE },
    ]);

    await expectVocabulary(
      service.convertDepartmentToDivision(1, upgradeDto()),
      ENTITY_CONVERSION_ERROR_VOCABULARY.UNMAPPED_ROLE_ON_CONVERSION,
    );
    expect(divisionRepository.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalled();
  });

  it('aborts the conversion when the approval gate rejects', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    operationPlanService.assertEntityConvertible.mockRejectedValue(
      new BadRequestException(
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
      ),
    );

    await expectVocabulary(
      service.convertDepartmentToDivision(1, upgradeDto()),
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
    );
    // Third arg = AOP-6910's all-years widening for the upgrade direction.
    expect(operationPlanService.assertEntityConvertible).toHaveBeenCalledWith(
      EOperationPlanEntityType.DEPARTMENT,
      1,
      true,
    );
    expect(divisionRepository.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalled();
    expect(transaction.commit).not.toHaveBeenCalled();
  });

  it('maps department admin to division admin and carries global roles unchanged', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 4, role: ERole.DEPARTMENT_ADMINISTRATOR },
      { userId: 5, role: ERole.STANDARD_USER },
    ]);

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
      [4],
      ERole.DIVISION_ADMINISTRATOR,
      EUserAssignment.DIVISION,
      100,
      transaction,
    );
    expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
      [5],
      ERole.STANDARD_USER,
      EUserAssignment.DIVISION,
      100,
      transaction,
    );
    expect(transaction.commit).toHaveBeenCalled();
  });

  it('rolls back the conversion when a junction move fails', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.moveWorkProgramsToDivision.mockRejectedValue(
      new Error('boom'),
    );

    await expect(
      service.convertDepartmentToDivision(1, upgradeDto()),
    ).rejects.toThrow();
    expect(transaction.rollback).toHaveBeenCalled();
    expect(transaction.commit).not.toHaveBeenCalled();
  });

  it('creates the division without re-registering the short name', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 1, role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT },
      { userId: 2, role: ERole.PERSONAL_ASSISTANT },
    ]);

    const result = await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(divisionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        clusterId: 5,
        shortName: 'DEP',
        fullName: 'Department Full Name',
        canHasAnOpPlan: true,
      }),
      transaction,
    );
    // No hasAnOpPlan in the create payload => the new division defaults to false.
    expect(divisionRepository.create.mock.calls[0][0]).not.toHaveProperty(
      'hasAnOpPlan',
    );
    expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
      [1],
      ERole.MANAGING_DIRECTOR,
      EUserAssignment.DIVISION,
      100,
      transaction,
    );
    expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
      [2],
      ERole.PERSONAL_ASSISTANT,
      EUserAssignment.DIVISION,
      100,
      transaction,
    );
    expect(userRoleService.removeRoleAssignment).toHaveBeenCalledWith(
      1,
      EUserAssignment.DEPARTMENT,
      ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
      transaction,
    );
    expect(conversionRepository.archiveDepartment).toHaveBeenCalledWith(
      1,
      100,
      transaction,
      expect.objectContaining({ archivedById: 9 }),
    );
    expect(transaction.commit).toHaveBeenCalled();
    expect(result).toEqual({ id: 100 });
  });

  // AOP-6910 AC 12.d / 12.g — archive provenance.

  it('records who archived the department', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 77,
    } as never);

    expect(conversionRepository.archiveDepartment).toHaveBeenCalledWith(
      1,
      100,
      transaction,
      expect.objectContaining({ archivedById: 77 }),
    );
  });

  it('archives with a null archiver when there is no session user', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(1, upgradeDto());

    expect(conversionRepository.archiveDepartment).toHaveBeenCalledWith(
      1,
      100,
      transaction,
      expect.objectContaining({ archivedById: null }),
    );
  });

  it('snapshots personnel roles at archive time', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 11, role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT },
      { userId: 12, role: ERole.OFFICE_MANAGER },
    ]);
    userService.findAllByIds.mockResolvedValue([
      { id: 11, firstName: 'Hank', lastName: 'Head' },
      { id: 12, firstName: 'Olive', lastName: 'Manager' },
    ]);

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(conversionRepository.archiveDepartment).toHaveBeenCalledWith(
      1,
      100,
      transaction,
      {
        archivedById: 9,
        archivedRoleSnapshot: [
          {
            userId: 11,
            role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
            fullName: 'Hank Head',
          },
          { userId: 12, role: ERole.OFFICE_MANAGER, fullName: 'Olive Manager' },
        ],
      },
    );
  });

  it('captures the snapshot before the role remap moves the assignments', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 11, role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT },
    ]);

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    // The snapshot must be built from the DEPARTMENT-side roles; if it were read
    // after applyRoleRemap it would capture MANAGING_DIRECTOR instead.
    const [, , , provenance] =
      conversionRepository.archiveDepartment.mock.calls[0];
    expect(provenance.archivedRoleSnapshot).toEqual([
      expect.objectContaining({
        role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
      }),
    ]);
    expect(userService.findAllByIds.mock.invocationCallOrder[0]).toBeLessThan(
      userService.addRolesAndAssignment.mock.invocationCallOrder[0],
    );
  });

  it('falls back to a placeholder name for an unresolvable user', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 404, role: ERole.OFFICE_MANAGER },
    ]);
    userService.findAllByIds.mockResolvedValue([]);

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    const [, , , provenance] =
      conversionRepository.archiveDepartment.mock.calls[0];
    expect(provenance.archivedRoleSnapshot).toEqual([
      { userId: 404, role: ERole.OFFICE_MANAGER, fullName: '#404' },
    ]);
  });

  it('stores a null snapshot when the department had no assignments', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([]);

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(conversionRepository.archiveDepartment).toHaveBeenCalledWith(
      1,
      100,
      transaction,
      { archivedById: 9, archivedRoleSnapshot: null },
    );
  });

  it('re-homes units to the division (manpower unit linkages survive)', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(conversionRepository.moveUnitsToDivision).toHaveBeenCalledWith(
      1,
      100,
      transaction,
    );
  });

  // AOP-6910 AC 6 — global unit choice; keeping them is opt-in.
  it('keeps units on the department when requested', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(
      1,
      upgradeDto({ keepUnitsOnDepartment: true }),
      { id: 9 } as never,
    );

    expect(conversionRepository.moveUnitsToDivision).not.toHaveBeenCalled();
    // The units stay pointed at the archived department and stay active — the
    // conversion never writes isArchived on a unit.
    expect(transaction.commit).toHaveBeenCalled();
  });

  // AOP-6910 AC 4.c.i — the new division lands in the admin-selected cluster.
  it('creates the division in the requested cluster', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(
      1,
      upgradeDto({ clusterId: 11 }),
      { id: 9 } as never,
    );

    // Validated inside the conversion transaction before the division is created.
    expect(clusterService.findById).toHaveBeenCalledWith(11, true, transaction);
    expect(divisionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ clusterId: 11 }),
      transaction,
    );
    // The auto-derive fallback must not run when a cluster was requested.
    expect(divisionRepository.findOne).not.toHaveBeenCalled();
  });

  it('propagates a cluster-not-found for an unknown requested cluster', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    clusterService.findById.mockRejectedValue(
      new NotFoundException(CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND),
    );

    await expectVocabulary(
      service.convertDepartmentToDivision(1, upgradeDto({ clusterId: 999 })),
      CLUSTER_ERROR_VOCABULARY.CLUSTER_NOT_FOUND,
    );
    expect(divisionRepository.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalled();
  });

  it('moves the department objective junctions to the division (tiers unchanged)', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    // Ownership moves to the division; objective tiers/edges are left untouched.
    expect(conversionRepository.moveObjectivesToDivision).toHaveBeenCalledWith(
      1,
      100,
      transaction,
    );
  });

  it('emits enriched upgrade_to_division audit', async () => {
    // Reporting department (divisionId set) → exercises relatedDivisionId.
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue({
      ...standaloneDepartment(),
      divisionId: 42,
    });
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 11, role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT },
      { userId: 12, role: ERole.DEPARTMENT_ADMINISTRATOR },
    ]);
    // Parent division — resolved both for the target cluster and the audit's
    // former-parent short name.
    divisionRepository.findOne.mockResolvedValue({
      id: 42,
      shortName: 'PAR',
      clusterId: 5,
    });
    divisionRepository.create.mockResolvedValue({
      id: 100,
      clusterId: 5,
      shortName: 'DEP',
      fullName: 'Department Full Name',
    });
    userService.findAllByIds.mockResolvedValue([
      { id: 11, firstName: 'Hank', lastName: 'Head' },
      { id: 12, firstName: 'Ada', lastName: 'Admin' },
    ]);
    auditActorContext.forUser.mockResolvedValue({
      actor: { id: 9 },
      actorRoles: [ERole.PLATFORM_ADMINISTRATOR],
    });

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(auditLogService.logAction).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: EAuditAction.UPGRADE_TO_DIVISION,
        entityId: 1,
        metadata: expect.objectContaining({
          departmentId: 1,
          divisionId: 100,
          relatedDivisionId: 42,
        }),
        snapshot: expect.objectContaining({
          clusterShortName: 'CLU',
          divisionShortName: 'PAR',
          headOfDepartmentFullName: 'Hank Head',
          departmentAdministratorFullNames: 'Ada Admin',
          upgradedToDivisionShortName: 'DEP',
        }),
      }),
    );
    // Audit is emitted only after the transaction commits.
    expect(transaction.commit.mock.invocationCallOrder[0]).toBeLessThan(
      auditLogService.logAction.mock.invocationCallOrder[0],
    );
  });

  it('sets convertedFrom short name on companion create log', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    divisionRepository.create.mockResolvedValue({
      id: 100,
      clusterId: 5,
      shortName: 'DEP',
      fullName: 'Department Full Name',
    });
    auditActorContext.forUser.mockResolvedValue({
      actor: { id: 9 },
      actorRoles: [ERole.PLATFORM_ADMINISTRATOR],
    });

    await service.convertDepartmentToDivision(1, upgradeDto(), {
      id: 9,
    } as never);

    expect(auditLogService.logCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        entityId: 100,
        snapshot: expect.objectContaining({
          convertedFromDepartmentShortName: 'DEP',
        }),
      }),
    );
  });

  // Fallback path only — the HTTP DTO requires `clusterId`, so this covers a
  // programmatic caller that supplies none (AOP-6910 keeps the auto-derive).
  it('resolves the target cluster from the parent division for a reporting department', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue({
      ...standaloneDepartment(),
      divisionId: 42,
      clusterId: 5,
    });
    divisionRepository.findOne.mockResolvedValue({ id: 42, clusterId: 77 });

    await service.convertDepartmentToDivision(
      1,
      {} as ConvertDepartmentToDivisionDto,
      { id: 9 } as never,
    );

    expect(divisionRepository.findOne).toHaveBeenCalledWith(42, transaction);
    expect(divisionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ clusterId: 77 }),
      transaction,
    );
  });

  // AOP-6910 AC 4.a — preflight (read-only, no transaction)

  describe('getUpgradePreflight', () => {
    it('reports missing years for a department that owns its plans', async () => {
      departmentRepository.findOne.mockResolvedValue(standaloneDepartment());
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        [CONVERSION_PREFLIGHT_EARLIEST_YEAR],
      );

      const result = await service.getUpgradePreflight(1);

      expect(result.hasOwnOpPlan).toBe(true);
      expect(result.missingYears).toContain(
        CONVERSION_PREFLIGHT_EARLIEST_YEAR + 1,
      );
      expect(result.missingYears).not.toContain(
        CONVERSION_PREFLIGHT_EARLIEST_YEAR,
      );
    });

    it('skips the check for a department that contributes to its parent', async () => {
      departmentRepository.findOne.mockResolvedValue({
        ...standaloneDepartment(),
        canHasAnOpPlan: false,
      });

      const result = await service.getUpgradePreflight(1);

      expect(result).toEqual({ hasOwnOpPlan: false, missingYears: [] });
      expect(
        operationPlanService.getOpPlanYearsAcrossConversionChain,
      ).not.toHaveBeenCalled();
    });

    it('reports no gaps when every year is covered', async () => {
      departmentRepository.findOne.mockResolvedValue(standaloneDepartment());
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        fullyCoveredYears(),
      );

      const result = await service.getUpgradePreflight(1);

      expect(result).toEqual({ hasOwnOpPlan: true, missingYears: [] });
    });

    // AC 4.a.ii — the toggle only says the department MAY own plans. One that
    // never planned reports hasOwnOpPlan: false and raises no warning, so the
    // field means "has", not "may have".
    it('reports hasOwnOpPlan false for a toggle-on department that never planned', async () => {
      departmentRepository.findOne.mockResolvedValue(standaloneDepartment());
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        [],
      );

      const result = await service.getUpgradePreflight(1);

      expect(result).toEqual({ hasOwnOpPlan: false, missingYears: [] });
    });

    it('reads years across the conversion chain, not just the entity', async () => {
      departmentRepository.findOne.mockResolvedValue(standaloneDepartment());
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        fullyCoveredYears(),
      );

      await service.getUpgradePreflight(1);

      expect(
        operationPlanService.getOpPlanYearsAcrossConversionChain,
      ).toHaveBeenCalledWith(EOperationPlanEntityType.DEPARTMENT, 1);
    });

    it('rejects an archived source so both halves of the flow agree', async () => {
      departmentRepository.findOne.mockResolvedValue({
        ...standaloneDepartment(),
        isArchived: true,
      });

      await expectVocabulary(
        service.getUpgradePreflight(1),
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    });

    it('throws when the department does not exist', async () => {
      departmentRepository.findOne.mockResolvedValue(null);

      await expectVocabulary(
        service.getUpgradePreflight(404),
        DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
      );
    });
  });

  // AOP-7082 AC 4.a — downgrade preflight (read-only, no transaction)

  describe('getDowngradePreflight', () => {
    it('reports the missing OP plan years for a division', async () => {
      divisionRepository.findOne.mockResolvedValue(activeDivision());
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        [CONVERSION_PREFLIGHT_EARLIEST_YEAR],
      );

      const result = await service.getDowngradePreflight(2);

      expect(result.hasOwnOpPlan).toBe(true);
      expect(result.missingYears).toContain(
        CONVERSION_PREFLIGHT_EARLIEST_YEAR + 1,
      );
      expect(result.missingYears).not.toContain(
        CONVERSION_PREFLIGHT_EARLIEST_YEAR,
      );
      // Ascending, and read across the conversion chain rather than per-entity.
      expect(result.missingYears).toEqual([...result.missingYears].sort());
      expect(
        operationPlanService.getOpPlanYearsAcrossConversionChain,
      ).toHaveBeenCalledWith(EOperationPlanEntityType.DIVISION, 2);
    });

    it('reports no own plan for a contributing division', async () => {
      divisionRepository.findOne.mockResolvedValue({
        ...activeDivision(),
        canHasAnOpPlan: false,
      });

      const result = await service.getDowngradePreflight(2);

      expect(result).toEqual({ hasOwnOpPlan: false, missingYears: [] });
      // The toggle short-circuits before any plan read.
      expect(
        operationPlanService.getOpPlanYearsAcrossConversionChain,
      ).not.toHaveBeenCalled();
    });

    it('reports no own plan when the division has no plans at all', async () => {
      divisionRepository.findOne.mockResolvedValue(activeDivision());
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        [],
      );

      const result = await service.getDowngradePreflight(2);

      // Toggle on but nothing ever planned: no history for a gap to exist in, so
      // no warning is raised.
      expect(result).toEqual({ hasOwnOpPlan: false, missingYears: [] });
    });

    it('rejects an archived source so both halves of the flow agree', async () => {
      divisionRepository.findOne.mockResolvedValue({
        ...activeDivision(),
        isArchived: true,
      });

      await expectVocabulary(
        service.getDowngradePreflight(2),
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
    });

    it('throws when the division does not exist', async () => {
      divisionRepository.findOne.mockResolvedValue(null);

      await expectVocabulary(
        service.getDowngradePreflight(404),
        DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
      );
    });
  });

  // Downgrade: Division -> Department (AOP-4875 P5, new AC in AOP-7082)

  describe('convertDivisionToDepartment', () => {
    // AOP-7082 AC 4.b.1/4.b.2 — `targetType` and `clusterId` are both required
    // now, so every call needs them. Overrides keep each test's intent visible.
    const downgradeDto = (
      overrides: Partial<ConvertDivisionToDepartmentDto> = {},
    ): ConvertDivisionToDepartmentDto => ({
      targetType: EDepartmentType.DEPARTMENT,
      clusterId: 7,
      ...overrides,
    });

    it('accepts a cluster plus an optional parent division in the same cluster', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      divisionRepository.findOne.mockResolvedValue({
        id: 8,
        isArchived: false,
        clusterId: 7,
      });

      await service.convertDivisionToDepartment(
        2,
        downgradeDto({ divisionId: 8 }),
        { id: 9 } as never,
      );

      // Was a 400 before AOP-7082 (the P5 XOR); now the valid "reports to a
      // Division" payload.
      expect(departmentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ clusterId: 7, divisionId: 8 }),
        transaction,
      );
      expect(transaction.commit).toHaveBeenCalled();
    });

    it('rejects a parent division outside the selected cluster', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      divisionRepository.findOne.mockResolvedValue({
        id: 8,
        isArchived: false,
        clusterId: 99,
      });

      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto({ divisionId: 8 })),
        ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
      expect(transaction.rollback).toHaveBeenCalled();
    });

    it('creates a Management Unit successor when targetType says so', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([
        { userId: 1, role: ERole.MANAGING_DIRECTOR },
      ]);

      await service.convertDivisionToDepartment(
        2,
        downgradeDto({ targetType: EDepartmentType.MANAGEMENT_UNIT }),
        { id: 9 } as never,
      );

      expect(departmentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ type: EDepartmentType.MANAGEMENT_UNIT }),
        transaction,
      );
      // A Management Unit shares the combined HoD/MU role, so the reversed map
      // needs no special case for it.
      expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
        [1],
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        EUserAssignment.DEPARTMENT,
        200,
        transaction,
      );
    });

    it('reassigns units to the successor by default', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );

      await service.convertDivisionToDepartment(2, downgradeDto(), {
        id: 9,
      } as never);

      expect(conversionRepository.moveUnitsToDepartment).toHaveBeenCalledWith(
        2,
        200,
        transaction,
      );
    });

    it('leaves units on the archived division when keepUnitsOnDivision is true', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );

      await service.convertDivisionToDepartment(
        2,
        downgradeDto({ keepUnitsOnDivision: true }),
        { id: 9 } as never,
      );

      expect(conversionRepository.moveUnitsToDepartment).not.toHaveBeenCalled();
      // Only the unit move is skipped — the other junction moves are unaffected
      // by the choice. Unit survival/placement is asserted end-to-end in
      // `convert-division-to-department.e2e-spec.ts` (AC 6.a / 6.a.i); a mocked
      // repository cannot show it.
      expect(
        conversionRepository.moveWorkEntitiesToDepartment,
      ).toHaveBeenCalledWith(2, 200, transaction);
      expect(transaction.commit).toHaveBeenCalled();
    });

    it('rejects placing the department under the division being converted', async () => {
      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto({ divisionId: 2 })),
        ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
      );
      expect(conversionRepository.lockDivisionForUpdate).not.toHaveBeenCalled();
    });

    it('throws when the source division is not found', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(null);

      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto()),
        DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
      expect(transaction.rollback).toHaveBeenCalled();
    });

    it('rejects an archived source division', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue({
        ...activeDivision(),
        isArchived: true,
      });

      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto()),
        ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
    });

    it('blocks demotion while the division has active child departments', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.countActiveChildDepartments.mockResolvedValue(2);

      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto()),
        ENTITY_CONVERSION_ERROR_VOCABULARY.DIVISION_HAS_CHILD_DEPARTMENTS,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
      expect(transaction.rollback).toHaveBeenCalled();
    });

    it('aborts when the approval gate rejects the division', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      operationPlanService.assertEntityConvertible.mockRejectedValue(
        new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
        ),
      );

      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto()),
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
      );
      // AOP-7082 AC 2.b/3.b — the demotion now passes the all-years flag, so a
      // past-year unapproved plan blocks it just like a current/future one.
      expect(operationPlanService.assertEntityConvertible).toHaveBeenCalledWith(
        EOperationPlanEntityType.DIVISION,
        2,
        true,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
    });

    it('rejects a reporting placement under an archived target division', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      divisionRepository.findOne.mockResolvedValue({
        id: 8,
        isArchived: true,
        clusterId: 7,
      });

      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto({ divisionId: 8 })),
        ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
    });

    it('rejects a reporting placement under a nonexistent target division', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      divisionRepository.findOne.mockResolvedValue(null);

      await expectVocabulary(
        service.convertDivisionToDepartment(
          2,
          downgradeDto({ divisionId: 999 }),
        ),
        DIVISION_ERROR_VOCABULARY.DIVISION_NOT_FOUND,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
      expect(transaction.rollback).toHaveBeenCalled();
    });

    it('demotes to a standalone department with the reversed role map', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([
        { userId: 1, role: ERole.MANAGING_DIRECTOR },
        { userId: 4, role: ERole.DIVISION_ADMINISTRATOR },
        { userId: 5, role: ERole.STANDARD_USER },
      ]);

      const result = await service.convertDivisionToDepartment(
        2,
        downgradeDto(),
        { id: 9 } as never,
      );

      expect(clusterService.findById).toHaveBeenCalledWith(
        7,
        true,
        transaction,
      );
      expect(departmentRepository.create).toHaveBeenCalledWith(
        {
          type: EDepartmentType.DEPARTMENT,
          shortName: 'DIV',
          fullName: 'Division Full Name',
          canHasAnOpPlan: true,
          clusterId: 7,
          divisionId: null,
        },
        transaction,
      );
      expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
        [1],
        ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        EUserAssignment.DEPARTMENT,
        200,
        transaction,
      );
      expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
        [4],
        ERole.DEPARTMENT_ADMINISTRATOR,
        EUserAssignment.DEPARTMENT,
        200,
        transaction,
      );
      expect(userService.addRolesAndAssignment).toHaveBeenCalledWith(
        [5],
        ERole.STANDARD_USER,
        EUserAssignment.DEPARTMENT,
        200,
        transaction,
      );
      expect(userRoleService.removeRoleAssignment).toHaveBeenCalledWith(
        2,
        EUserAssignment.DIVISION,
        ERole.MANAGING_DIRECTOR,
        transaction,
      );
      expect(conversionRepository.moveUnitsToDepartment).toHaveBeenCalledWith(
        2,
        200,
        transaction,
      );
      expect(
        conversionRepository.moveWorkEntitiesToDepartment,
      ).toHaveBeenCalledWith(2, 200, transaction);
      expect(
        conversionRepository.moveWorkProgramsToDepartment,
      ).toHaveBeenCalledWith(2, 200, transaction);
      expect(
        conversionRepository.moveObjectivesToDepartment,
      ).toHaveBeenCalledWith(2, 200, transaction);
      // AOP-7082 added the provenance argument; the snapshot's *content* is
      // owned by the dedicated AC 12.d / 12.g specs below, so this role-map test
      // only pins that the archiver is threaded through.
      expect(conversionRepository.archiveDivision).toHaveBeenCalledWith(
        2,
        200,
        transaction,
        expect.objectContaining({ archivedById: 9 }),
      );
      expect(transaction.commit).toHaveBeenCalled();
      expect(result).toEqual({ id: 200 });
    });

    it('demotes to a reporting department under an active target division', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      divisionRepository.findOne.mockResolvedValue({
        id: 8,
        isArchived: false,
        clusterId: 7,
      });

      await service.convertDivisionToDepartment(
        2,
        downgradeDto({ divisionId: 8 }),
        { id: 9 } as never,
      );

      // `clusterId` is required since AOP-7082, so the successor always carries
      // one — it is no longer null on a reporting placement.
      expect(departmentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ clusterId: 7, divisionId: 8 }),
        transaction,
      );
      // ...and the cluster is validated on every request, not only standalone.
      expect(clusterService.findById).toHaveBeenCalledWith(
        7,
        true,
        transaction,
      );
    });

    it('aborts when the division carries a role outside the downgrade map', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([
        { userId: 3, role: ERole.EXECUTIVE },
      ]);

      await expectVocabulary(
        service.convertDivisionToDepartment(2, downgradeDto()),
        ENTITY_CONVERSION_ERROR_VOCABULARY.UNMAPPED_ROLE_ON_CONVERSION,
      );
      expect(departmentRepository.create).not.toHaveBeenCalled();
    });

    it('rolls back the demotion when a junction move fails', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.moveWorkProgramsToDepartment.mockRejectedValue(
        new Error('boom'),
      );

      await expect(
        service.convertDivisionToDepartment(2, downgradeDto()),
      ).rejects.toThrow();
      expect(transaction.rollback).toHaveBeenCalled();
      expect(transaction.commit).not.toHaveBeenCalled();
    });

    it('requires acknowledgement when OP plan years are missing', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      // Owns a plan only for the floor year -> every later year is a gap.
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        [CONVERSION_PREFLIGHT_EARLIEST_YEAR],
      );

      const error = (await service
        .convertDivisionToDepartment(2, downgradeDto())
        .catch((e) => e)) as HttpException;

      // `toMatchObject`, not `expectVocabulary`: the 282 body carries the
      // missing years alongside the vocabulary entry so the FE can render them
      // without a second preflight call.
      expect(error.getResponse()).toMatchObject({
        error_code:
          ENTITY_CONVERSION_ERROR_VOCABULARY
            .MISSING_OP_PLAN_YEARS_NOT_ACKNOWLEDGED.error_code,
        missingYears: expect.arrayContaining([
          CONVERSION_PREFLIGHT_EARLIEST_YEAR + 1,
        ]),
      });
      expect(departmentRepository.create).not.toHaveBeenCalled();
      expect(transaction.rollback).toHaveBeenCalled();
    });

    it('proceeds once missing OP plan years are acknowledged', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      operationPlanService.getOpPlanYearsAcrossConversionChain.mockResolvedValue(
        [CONVERSION_PREFLIGHT_EARLIEST_YEAR],
      );

      await service.convertDivisionToDepartment(
        2,
        downgradeDto({ acknowledgeMissingPlans: true }),
        { id: 9 } as never,
      );

      expect(departmentRepository.create).toHaveBeenCalled();
      expect(transaction.commit).toHaveBeenCalled();
    });

    // AOP-7082 AC 12.d / 12.g — archive provenance, mirroring the upgrade specs.

    it('records who archived the division', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );

      await service.convertDivisionToDepartment(2, downgradeDto(), {
        id: 77,
      } as never);

      expect(conversionRepository.archiveDivision).toHaveBeenCalledWith(
        2,
        200,
        transaction,
        expect.objectContaining({ archivedById: 77 }),
      );
    });

    it('records a null archiver when there is no session user', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );

      await service.convertDivisionToDepartment(2, downgradeDto());

      expect(conversionRepository.archiveDivision).toHaveBeenCalledWith(
        2,
        200,
        transaction,
        expect.objectContaining({ archivedById: null }),
      );
    });

    it('freezes the division personnel roles before the remap', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([
        { userId: 21, role: ERole.MANAGING_DIRECTOR },
        { userId: 22, role: ERole.OFFICE_MANAGER },
      ]);
      userService.findAllByIds.mockResolvedValue([
        { id: 21, firstName: 'Mary', lastName: 'Director' },
        { id: 22, firstName: 'Olive', lastName: 'Manager' },
      ]);

      await service.convertDivisionToDepartment(2, downgradeDto(), {
        id: 9,
      } as never);

      // One entry per user-role pair, names denormalised at capture time. The
      // snapshot must be built from the DIVISION-side roles; if it were read
      // after applyRoleRemap it would capture HEAD_OF_DEPARTMENT instead of
      // MANAGING_DIRECTOR.
      const [, , , provenance] =
        conversionRepository.archiveDivision.mock.calls[0];
      expect(provenance.archivedRoleSnapshot).toEqual([
        {
          userId: 21,
          role: ERole.MANAGING_DIRECTOR,
          fullName: 'Mary Director',
        },
        { userId: 22, role: ERole.OFFICE_MANAGER, fullName: 'Olive Manager' },
      ]);
      expect(userService.findAllByIds.mock.invocationCallOrder[0]).toBeLessThan(
        userService.addRolesAndAssignment.mock.invocationCallOrder[0],
      );
    });

    it('captures one snapshot entry per role for a multi-role user', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([
        { userId: 21, role: ERole.MANAGING_DIRECTOR },
        { userId: 21, role: ERole.OFFICE_MANAGER },
      ]);
      userService.findAllByIds.mockResolvedValue([
        { id: 21, firstName: 'Mary', lastName: 'Director' },
      ]);

      await service.convertDivisionToDepartment(2, downgradeDto(), {
        id: 9,
      } as never);

      const [, , , provenance] =
        conversionRepository.archiveDivision.mock.calls[0];
      expect(provenance.archivedRoleSnapshot).toEqual([
        {
          userId: 21,
          role: ERole.MANAGING_DIRECTOR,
          fullName: 'Mary Director',
        },
        { userId: 21, role: ERole.OFFICE_MANAGER, fullName: 'Mary Director' },
      ]);
    });

    it('stores a null role snapshot when the division had no assignments', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([]);

      await service.convertDivisionToDepartment(2, downgradeDto(), {
        id: 9,
      } as never);

      // null, not [] — "nothing was captured" must stay distinguishable from
      // "captured an empty set" for rows archived before the migration.
      expect(conversionRepository.archiveDivision).toHaveBeenCalledWith(
        2,
        200,
        transaction,
        { archivedById: 9, archivedRoleSnapshot: null },
      );
    });

    it('emits enriched downgrade_to_department audit', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([
        { userId: 21, role: ERole.MANAGING_DIRECTOR },
        { userId: 22, role: ERole.DIVISION_ADMINISTRATOR },
      ]);
      userService.findAllByIds.mockResolvedValue([
        { id: 21, firstName: 'Mary', lastName: 'Director' },
        { id: 22, firstName: 'Dan', lastName: 'Admin' },
      ]);
      auditActorContext.forUser.mockResolvedValue({
        actor: { id: 9 },
        actorRoles: [ERole.PLATFORM_ADMINISTRATOR],
      });

      await service.convertDivisionToDepartment(2, downgradeDto(), {
        id: 9,
      } as never);

      expect(auditLogService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          actionType: EAuditAction.DOWNGRADE_TO_DEPARTMENT,
          entityId: 2,
          metadata: expect.objectContaining({
            divisionId: 2,
            departmentId: 200,
          }),
          snapshot: expect.objectContaining({
            clusterShortName: 'CLU',
            managingDirectorFullName: 'Mary Director',
            divisionAdministratorFullNames: 'Dan Admin',
            downgradedToDepartmentShortName: 'DIV',
            departmentClusterShortName: 'CLU',
          }),
        }),
      );
      expect(auditLogService.logCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          entityId: 200,
          snapshot: expect.objectContaining({
            convertedFromDivisionShortName: 'DIV',
          }),
        }),
      );
      expect(transaction.commit.mock.invocationCallOrder[0]).toBeLessThan(
        auditLogService.logAction.mock.invocationCallOrder[0],
      );
    });
  });
});
