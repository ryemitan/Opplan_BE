import { Test } from '@nestjs/testing';
import { BadRequestException, HttpException } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { EntityConversionService } from './entity-conversion.service';
import { EntityConversionRepository } from './entity-conversion.repository';
import { DivisionRepository } from '@modules/division/division.repository';
import { DivisionService } from '@modules/division/division.service';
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

describe('EntityConversionService', () => {
  let service: EntityConversionService;
  let conversionRepository: Record<string, jest.Mock>;
  let divisionRepository: Record<string, jest.Mock>;
  let divisionService: Record<string, jest.Mock>;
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
          provide: UserService,
          useFactory: () => ({ addRolesAndAssignment: jest.fn() }),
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

  it('emits PROMOTED and division-created audit entries after commit', async () => {
    conversionRepository.lockDepartmentForUpdate.mockResolvedValue(
      standaloneDepartment(),
    );
    auditActorContext.forUser.mockResolvedValue({
      actor: { id: 9 },
      actorRoles: [ERole.PLATFORM_ADMINISTRATOR],
    });

    await service.convertDepartmentToDivision(1, { id: 9 } as never);

    expect(auditLogService.logAction).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: EAuditAction.PROMOTED,
        entityId: 1,
      }),
    );
    expect(auditLogService.logCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        entityId: 100,
        metadata: expect.objectContaining({ convertedFromDepartmentId: 1 }),
      }),
    );
    // Audit is emitted only after the transaction commits.
    expect(transaction.commit.mock.invocationCallOrder[0]).toBeLessThan(
      auditLogService.logAction.mock.invocationCallOrder[0],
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
});
