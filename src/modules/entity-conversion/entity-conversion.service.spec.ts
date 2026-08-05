import { Test } from '@nestjs/testing';
import { BadRequestException, HttpException } from '@nestjs/common';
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
      service.convertDepartmentToDivision(1),
      DEPARTMENT_ERROR_VOCABULARY.DEPARTMENT_NOT_FOUND,
    );
    expect(divisionRepository.create).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalled();
  });

  it('rejects a Management Unit source', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue({
      ...standaloneDepartment(),
      type: EDepartmentType.MANAGEMENT_UNIT,
    });

    await expectVocabulary(
      service.convertDepartmentToDivision(1),
      ENTITY_CONVERSION_ERROR_VOCABULARY.SOURCE_ENTITY_NOT_CONVERTIBLE,
    );
    expect(divisionRepository.create).not.toHaveBeenCalled();
  });

  it('aborts when the source carries a role outside the conversion map', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    conversionRepository.getEntityRoleAssignments.mockResolvedValue([
      { userId: 3, role: ERole.EXECUTIVE },
    ]);

    await expectVocabulary(
      service.convertDepartmentToDivision(1),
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
      service.convertDepartmentToDivision(1),
      ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
    );
    expect(operationPlanService.assertEntityConvertible).toHaveBeenCalledWith(
      EOperationPlanEntityType.DEPARTMENT,
      1,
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

    await service.convertDepartmentToDivision(1, { id: 9 } as never);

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

    await expect(service.convertDepartmentToDivision(1)).rejects.toThrow();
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

    const result = await service.convertDepartmentToDivision(1, {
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
    );
    expect(transaction.commit).toHaveBeenCalled();
    expect(result).toEqual({ id: 100 });
  });

  it('re-homes units to the division (manpower unit linkages survive)', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(1, { id: 9 } as never);

    expect(conversionRepository.moveUnitsToDivision).toHaveBeenCalledWith(
      1,
      100,
      transaction,
    );
  });

  it('moves the department objective junctions to the division (tiers unchanged)', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );

    await service.convertDepartmentToDivision(1, { id: 9 } as never);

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

    await service.convertDepartmentToDivision(1, { id: 9 } as never);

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

    await service.convertDepartmentToDivision(1, { id: 9 } as never);

    expect(auditLogService.logCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        entityId: 100,
        snapshot: expect.objectContaining({
          convertedFromDepartmentShortName: 'DEP',
        }),
      }),
    );
  });

  it('resolves the target cluster from the parent division for a reporting department', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue({
      ...standaloneDepartment(),
      divisionId: 42,
      clusterId: 5,
    });
    divisionRepository.findOne.mockResolvedValue({ id: 42, clusterId: 77 });

    await service.convertDepartmentToDivision(1, { id: 9 } as never);

    expect(divisionRepository.findOne).toHaveBeenCalledWith(42, transaction);
    expect(divisionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ clusterId: 77 }),
      transaction,
    );
  });

  // Downgrade: Division -> Department (AOP-4875 P5)

  describe('convertDivisionToDepartment', () => {
    it('rejects when both clusterId and divisionId are provided (before any transaction)', async () => {
      await expectVocabulary(
        service.convertDivisionToDepartment(2, { clusterId: 7, divisionId: 8 }),
        ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
      );
      expect(conversionRepository.lockDivisionForUpdate).not.toHaveBeenCalled();
    });

    it('rejects placing the department under the division being converted', async () => {
      await expectVocabulary(
        service.convertDivisionToDepartment(2, { divisionId: 2 }),
        ENTITY_CONVERSION_ERROR_VOCABULARY.INVALID_TARGET_PLACEMENT,
      );
      expect(conversionRepository.lockDivisionForUpdate).not.toHaveBeenCalled();
    });

    it('throws when the source division is not found', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(null);

      await expectVocabulary(
        service.convertDivisionToDepartment(2, { clusterId: 7 }),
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
        service.convertDivisionToDepartment(2, { clusterId: 7 }),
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
        service.convertDivisionToDepartment(2, { clusterId: 7 }),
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
        service.convertDivisionToDepartment(2, { clusterId: 7 }),
        ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
      );
      expect(operationPlanService.assertEntityConvertible).toHaveBeenCalledWith(
        EOperationPlanEntityType.DIVISION,
        2,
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
      });

      await expectVocabulary(
        service.convertDivisionToDepartment(2, { divisionId: 8 }),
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
        service.convertDivisionToDepartment(2, { divisionId: 999 }),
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
        { clusterId: 7 },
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
      expect(conversionRepository.archiveDivision).toHaveBeenCalledWith(
        2,
        200,
        transaction,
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
      });

      await service.convertDivisionToDepartment(2, { divisionId: 8 }, {
        id: 9,
      } as never);

      expect(departmentRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ clusterId: null, divisionId: 8 }),
        transaction,
      );
      expect(clusterService.findById).not.toHaveBeenCalled();
    });

    it('aborts when the division carries a role outside the downgrade map', async () => {
      conversionRepository.lockDivisionForUpdate.mockResolvedValue(
        activeDivision(),
      );
      conversionRepository.getEntityRoleAssignments.mockResolvedValue([
        { userId: 3, role: ERole.EXECUTIVE },
      ]);

      await expectVocabulary(
        service.convertDivisionToDepartment(2, { clusterId: 7 }),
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
        service.convertDivisionToDepartment(2, { clusterId: 7 }),
      ).rejects.toThrow();
      expect(transaction.rollback).toHaveBeenCalled();
      expect(transaction.commit).not.toHaveBeenCalled();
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

      await service.convertDivisionToDepartment(2, { clusterId: 7 }, {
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
