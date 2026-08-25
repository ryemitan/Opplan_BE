import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { TierService } from './tier.service';
import { TierRepository } from './repositories/tier.repository';
import { GetTierListDto } from './dto/get-tier-list.dto';
import { CreateTierDto } from './dto/create-tier.dto';
import { ETierStatus } from './enums/tier-status.enum';
import { ObjectiveService } from '../objective/objective.service';
import { OperationPlanService } from '../operation-plan/operation-plan.service';
import { EAssessmentLevelType } from '../../common/enums/assessment-level.enum';
import { EOrganizationalLayer } from '../../common/enums/organizational-layer.enum';
import { TIER_ERROR_VOCABULARY } from '../../common/error-vocabularies/tier.error.vocabulary';
import { User } from '../../common/database/models/user.model';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';
import { EAuditAction } from '../audit-log/enums/audit-action.enum';
import { EAuditEntity } from '../audit-log/enums/audit-entity.enum';

const mockTierRepository = () => ({
  findAllWithRelations: jest.fn(),
  findByIdWithRelations: jest.fn(),
  existsByName: jest.fn().mockResolvedValue(false),
  createWithChildren: jest.fn(),
  updateWithChildren: jest.fn(),
  setRetired: jest.fn(),
  deleteWithChildren: jest.fn(),
});
const mockObjectiveService = () => ({
  countObjectivesByTierIds: jest.fn().mockResolvedValue(0),
});
const mockOperationPlanService = () => ({
  getOpTierIdsInUse: jest.fn().mockResolvedValue(new Set<number>()),
});
const MOCK_CHANGES = [
  { field: 'name', oldValue: 'Tier 2', newValue: 'Renamed' },
];
const mockAuditLogService = () => ({
  logAction: jest.fn(),
  logUpdate: jest.fn(),
  diffChanges: jest.fn().mockReturnValue(MOCK_CHANGES),
});
/** The Platform Administrator performing every tier mutation under test. */
const PLATFORM_ADMIN = { id: 7 } as User;
const ACTOR_CONTEXT = {
  actor: { id: 7, firstName: 'Ada', lastName: 'Admin', email: 'ada@op.test' },
  actorRoles: ['platform_administrator'],
};
const mockAuditActorContext = () => ({
  forUser: jest
    .fn()
    .mockImplementation((user?: User) => (user ? ACTOR_CONTEXT : null)),
});
const mockTransaction = { commit: jest.fn(), rollback: jest.fn() };
const mockSequelize = () => ({
  transaction: jest.fn().mockResolvedValue(mockTransaction),
});

/** Minimal stored-tier shape the service reads (org levels + assessment children). */
const makeTier = (over: Partial<Record<string, unknown>> = {}) =>
  ({
    id: 2,
    name: 'Tier 2',
    isRetired: false,
    createdAt: new Date('2026-08-10T00:00:00.000Z'),
    updatedAt: new Date('2026-08-10T00:00:00.000Z'),
    organizationalLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
    assessmentLevels: [
      { id: 2, type: EAssessmentLevelType.OP },
      { id: 6, type: EAssessmentLevelType.OBJECTIVE },
    ],
    ...over,
  }) as any;

describe('TierService', () => {
  let service: TierService;
  let tierRepository: ReturnType<typeof mockTierRepository>;
  let objectiveService: ReturnType<typeof mockObjectiveService>;
  let operationPlanService: ReturnType<typeof mockOperationPlanService>;
  let auditLogService: ReturnType<typeof mockAuditLogService>;

  beforeEach(async () => {
    mockTransaction.commit.mockClear();
    mockTransaction.rollback.mockClear();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TierService,
        { provide: TierRepository, useFactory: mockTierRepository },
        { provide: ObjectiveService, useFactory: mockObjectiveService },
        { provide: OperationPlanService, useFactory: mockOperationPlanService },
        { provide: Sequelize, useFactory: mockSequelize },
        { provide: AuditLogService, useFactory: mockAuditLogService },
        {
          provide: AuditActorContextService,
          useFactory: mockAuditActorContext,
        },
      ],
    }).compile();

    service = module.get(TierService);
    tierRepository = module.get(TierRepository);
    objectiveService = module.get(ObjectiveService);
    operationPlanService = module.get(OperationPlanService);
    auditLogService = module.get(AuditLogService);
  });

  describe('findAll', () => {
    it('returns seeded tiers newest-first with org-levels and tab counts', async () => {
      const tiers = [
        makeTier({
          id: 4,
          name: 'Tier 3',
          createdAt: new Date('2026-08-10T04:00:00Z'),
        }),
        makeTier({
          id: 3,
          name: 'Tier 2.5',
          createdAt: new Date('2026-08-10T03:00:00Z'),
        }),
        makeTier({
          id: 2,
          name: 'Tier 2',
          createdAt: new Date('2026-08-10T02:00:00Z'),
        }),
        makeTier({
          id: 1,
          name: 'Tier 1',
          createdAt: new Date('2026-08-10T01:00:00Z'),
        }),
      ];
      tierRepository.findAllWithRelations.mockResolvedValue(tiers);

      const result = await service.findAll({} as GetTierListDto);

      expect(result.count).toBe(4);
      expect(result.activeCount).toBe(4);
      expect(result.retiredCount).toBe(0);
      // Repo order (newest-first) is preserved.
      expect(result.rows.map((r) => r.id)).toEqual([4, 3, 2, 1]);
      expect(result.rows[0].organizationalLayer).toEqual(
        EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
      );
    });

    it('splits active and retired counts and filters by status', async () => {
      const tiers = [
        makeTier({ id: 4, name: 'Tier 3', isRetired: true }),
        makeTier({ id: 2, name: 'Tier 2', isRetired: false }),
        makeTier({ id: 1, name: 'Tier 1', isRetired: false }),
      ];
      tierRepository.findAllWithRelations.mockResolvedValue(tiers);

      const retired = await service.findAll({
        status: ETierStatus.RETIRED,
      } as GetTierListDto);
      expect(retired.rows.map((r) => r.id)).toEqual([4]);
      // Tab counts are independent of the status filter.
      expect(retired.activeCount).toBe(2);
      expect(retired.retiredCount).toBe(1);
      expect(retired.count).toBe(1);
    });

    it('matches search on tier name and organizational layer label', async () => {
      const tiers = [
        makeTier({
          id: 1,
          name: 'Tier 1',
          organizationalLayer: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        }),
        makeTier({
          id: 2,
          name: 'Tier 2',
          organizationalLayer:
            EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        }),
      ];
      tierRepository.findAllWithRelations.mockResolvedValue(tiers);

      // by name
      expect(
        (
          await service.findAll({ search: 'Tier 1' } as GetTierListDto)
        ).rows.map((r) => r.id),
      ).toEqual([1]);
      // by a PARTIAL organizational-layer term (worked before the fix too)
      expect(
        (
          await service.findAll({
            search: 'reporting to executive',
          } as GetTierListDto)
        ).rows.map((r) => r.id),
      ).toEqual([2]);
      // by the layer label exactly as the column renders it. This is the case
      // the bug broke: the old haystack was the enum token, so a needle carrying
      // "/" or the trailing "(L1)" could never be a substring of it.
      expect(
        (
          await service.findAll({
            search: 'Executive/Enterprise Level (L0)',
          } as GetTierListDto)
        ).rows.map((r) => r.id),
      ).toEqual([1]);
      expect(
        (
          await service.findAll({
            search: 'Function Reporting to Executive (L1)',
          } as GetTierListDto)
        ).rows.map((r) => r.id),
      ).toEqual([2]);
    });

    it('keeps tab counts consistent with a layer-label search', async () => {
      // Search runs BEFORE the active/retired split, so the tab counts describe
      // the searched set — a layer search must narrow both, not just the rows.
      tierRepository.findAllWithRelations.mockResolvedValue([
        makeTier({
          id: 1,
          name: 'Tier 1',
          organizationalLayer: EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
        }),
        makeTier({
          id: 2,
          name: 'Tier 3',
          organizationalLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
          isRetired: true,
        }),
      ]);

      const res = await service.findAll({
        search: 'Individual Contributor',
      } as GetTierListDto);

      expect(res.rows.map((r) => r.id)).toEqual([2]);
      expect(res.count).toBe(1);
      expect(res.activeCount).toBe(0);
      expect(res.retiredCount).toBe(1);
    });

    it('computes capability flags from linkage and usage', async () => {
      // Tier 2 has objective child 6 and op child 2. Linked objectives exist but
      // all are retired; no active-year OP usage → edit/delete blocked, retire ok.
      tierRepository.findAllWithRelations.mockResolvedValue([makeTier()]);
      objectiveService.countObjectivesByTierIds.mockImplementation(
        (_ids: number[], onlyActive = false) => (onlyActive ? 0 : 2),
      );
      operationPlanService.getOpTierIdsInUse.mockImplementation(
        (activeYearOnly = false) =>
          activeYearOnly ? new Set<number>() : new Set<number>([2]),
      );

      const { rows } = await service.findAll({} as GetTierListDto);

      expect(rows[0]).toMatchObject({
        canEdit: false,
        canDelete: false,
        canRetire: true,
      });
      // OP usage scan is batched — run once per variant, not per tier.
      expect(operationPlanService.getOpTierIdsInUse).toHaveBeenCalledTimes(2);
      expect(objectiveService.countObjectivesByTierIds).toHaveBeenCalledWith([
        6,
      ]);
      expect(objectiveService.countObjectivesByTierIds).toHaveBeenCalledWith(
        [6],
        true,
      );
    });

    it('blocks edit/delete on OP usage alone (no objective linkage)', async () => {
      // No linked objectives, but the tier's op child (id 2) is used by a
      // past-year OP plan only → edit/delete blocked (any-year), retire allowed
      // (active-year set empty). Exercises the OP-usage → flag path independent
      // of objective linkage.
      tierRepository.findAllWithRelations.mockResolvedValue([makeTier()]);
      objectiveService.countObjectivesByTierIds.mockResolvedValue(0);
      operationPlanService.getOpTierIdsInUse.mockImplementation(
        (activeYearOnly = false) =>
          activeYearOnly ? new Set<number>() : new Set<number>([2]),
      );

      const { rows } = await service.findAll({} as GetTierListDto);

      expect(rows[0]).toMatchObject({
        canEdit: false,
        canDelete: false,
        canRetire: true,
      });
    });
  });

  describe('findOne', () => {
    it('returns a tier with capability flags', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());

      const entity = await service.findOne(2);

      expect(entity).toMatchObject({
        id: 2,
        name: 'Tier 2',
        canEdit: true,
        canDelete: true,
        canRetire: true,
      });
    });

    it('throws TIER_NOT_FOUND for unknown id', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(
        new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND),
      );
    });
  });

  describe('create', () => {
    const dto = (over: Partial<CreateTierDto> = {}): CreateTierDto =>
      ({
        name: 'Regional Tier',
        organizationalLayer:
          EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        ...over,
      }) as CreateTierDto;

    it('creates tier with org-level children per policy', async () => {
      tierRepository.createWithChildren.mockResolvedValue({ id: 42 });
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ id: 42, name: 'Regional Tier' }),
      );

      const result = await service.create(dto());

      // Re-reads the created row (with capability flags) for the response.
      expect(result).toMatchObject({ id: 42, name: 'Regional Tier' });

      // A non-Unit tier materializes both an op and an objective child.
      const [payload, transaction] =
        tierRepository.createWithChildren.mock.calls[0];
      expect(payload.children).toEqual([
        { title: 'Regional Tier', type: EAssessmentLevelType.OP },
        { title: 'Regional Tier', type: EAssessmentLevelType.OBJECTIVE },
      ]);
      expect(payload.orgLayer).toEqual(
        EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
      );
      expect(transaction).toBe(mockTransaction);
      expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
      expect(mockTransaction.rollback).not.toHaveBeenCalled();
    });

    it('omits the objective child for a Unit tier', async () => {
      tierRepository.createWithChildren.mockResolvedValue({ id: 43 });
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ id: 43, name: 'Unit Tier' }),
      );

      await service.create(
        dto({
          name: 'Unit Tier',
          organizationalLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
        }),
      );

      expect(
        tierRepository.createWithChildren.mock.calls[0][0].children,
      ).toEqual([{ title: 'Unit Tier', type: EAssessmentLevelType.OP }]);
    });

    it('rejects duplicate name across active and retired', async () => {
      tierRepository.existsByName.mockResolvedValue(true);

      await expect(service.create(dto())).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_NAME_EXISTS),
      );
      expect(tierRepository.createWithChildren).not.toHaveBeenCalled();
    });

    /**
     * AOP-6914 dropped the combination check (and its 275): the organizational
     * layer is a single enum value, so "Cluster + Division" is no longer
     * representable and an out-of-enum value is rejected by the DTO's `@IsEnum`
     * before the service runs. What remains worth pinning at this layer is that
     * every layer reaches the repository verbatim.
     */
    it.each([
      EOrganizationalLayer.EXECUTIVE_ENTERPRISE,
      EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
      EOrganizationalLayer.FUNCTION_REPORTING_TO_L1,
      EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
    ])('passes the %s layer through to the repository', async (layer) => {
      tierRepository.createWithChildren.mockResolvedValue({ id: 44 });
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ id: 44, name: 'Regional Tier' }),
      );

      await service.create(dto({ organizationalLayer: layer }));

      const [payload] = tierRepository.createWithChildren.mock.calls[0];
      expect(payload.orgLayer).toBe(layer);
    });
  });

  describe('update', () => {
    // An unlinked, active tier: default mocks report 0 objective links and no OP
    // usage, so `canEdit` is true and the guard passes.
    const unlinkedTier = (over: Partial<Record<string, unknown>> = {}) =>
      makeTier(over);

    it('updates unlinked tier and cascades name to children', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(unlinkedTier());

      await service.update(2, { name: 'Renamed Tier' });

      const [payload, transaction] =
        tierRepository.updateWithChildren.mock.calls[0];
      expect(payload).toMatchObject({
        id: 2,
        name: 'Renamed Tier',
        orgLayer: undefined, // layer untouched → column not written
        objectiveChild: 'keep', // no org-level change → children unchanged
      });
      expect(transaction).toBe(mockTransaction);
      expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
      expect(mockTransaction.rollback).not.toHaveBeenCalled();
    });

    it('throws TIER_NOT_FOUND for an unknown id', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(null);

      await expect(service.update(999, { name: 'x' })).rejects.toThrow(
        new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND),
      );
      expect(tierRepository.updateWithChildren).not.toHaveBeenCalled();
    });

    it('blocks update when tier is linked or used', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(unlinkedTier());
      // A linked objective makes the tier non-editable.
      objectiveService.countObjectivesByTierIds.mockResolvedValue(3);

      await expect(service.update(2, { name: 'Renamed Tier' })).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_LINKED_CANNOT_EDIT),
      );
      expect(tierRepository.updateWithChildren).not.toHaveBeenCalled();
    });

    it('re-derives assessment-level children on org-level change', async () => {
      // Div/Standalone tier (has an objective child) → Unit-only drops it.
      tierRepository.findByIdWithRelations.mockResolvedValue(unlinkedTier());

      await service.update(2, {
        organizationalLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
      });

      expect(tierRepository.updateWithChildren.mock.calls[0][0]).toMatchObject({
        orgLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
        objectiveChild: 'remove',
      });

      // Reverse: a Unit-only tier (op child only) → Division adds the objective child.
      tierRepository.updateWithChildren.mockClear();
      tierRepository.findByIdWithRelations.mockResolvedValue(
        unlinkedTier({
          organizationalLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
          assessmentLevels: [{ id: 2, type: EAssessmentLevelType.OP }],
        }),
      );

      await service.update(2, {
        organizationalLayer:
          EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
      });

      expect(tierRepository.updateWithChildren.mock.calls[0][0]).toMatchObject({
        orgLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        objectiveChild: 'add',
      });
    });

    it('rejects duplicate name on update', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(unlinkedTier());
      tierRepository.existsByName.mockResolvedValue(true);

      await expect(
        service.update(2, { name: 'Some Other Tier' }),
      ).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_NAME_EXISTS),
      );
      expect(tierRepository.updateWithChildren).not.toHaveBeenCalled();
    });

    it('skips the uniqueness check for a case-only rename', async () => {
      // makeTier is "Tier 2"; a ci-equal rename can't collide, so existsByName
      // (which would match this tier's own row) must not gate the update.
      tierRepository.findByIdWithRelations.mockResolvedValue(unlinkedTier());
      tierRepository.existsByName.mockResolvedValue(true);

      await service.update(2, { name: 'TIER 2' });

      expect(tierRepository.existsByName).not.toHaveBeenCalled();
      expect(tierRepository.updateWithChildren.mock.calls[0][0]).toMatchObject({
        name: 'TIER 2',
      });
    });
  });

  describe('retire', () => {
    it('retires tier when objectives retired and no active-year OP', async () => {
      // Default mocks report 0 objective links + no OP usage → canRetire true.
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());

      const entity = await service.retire(2);

      expect(tierRepository.setRetired).toHaveBeenCalledWith(2, true);
      expect(entity).toMatchObject({ id: 2 });

      // Unit-only tier has no objective child → the objective check is vacuous;
      // retire depends on OP usage alone.
      tierRepository.setRetired.mockClear();
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({
          organizationalLayer: EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR,
          assessmentLevels: [{ id: 2, type: EAssessmentLevelType.OP }],
        }),
      );

      await service.retire(2);
      expect(tierRepository.setRetired).toHaveBeenCalledWith(2, true);
    });

    it('blocks retire on active objectives or active-year OP', async () => {
      // An active linked objective → 278.
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());
      objectiveService.countObjectivesByTierIds.mockResolvedValue(1);
      await expect(service.retire(2)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_CANNOT_RETIRE),
      );

      // Active-year OP usage → 278.
      objectiveService.countObjectivesByTierIds.mockResolvedValue(0);
      operationPlanService.getOpTierIdsInUse.mockResolvedValue(
        new Set<number>([2]),
      );
      await expect(service.retire(2)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_CANNOT_RETIRE),
      );
      expect(tierRepository.setRetired).not.toHaveBeenCalled();

      // Already retired → 279 (checked before eligibility).
      operationPlanService.getOpTierIdsInUse.mockResolvedValue(
        new Set<number>(),
      );
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ isRetired: true }),
      );
      await expect(service.retire(2)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_ALREADY_RETIRED),
      );
    });

    it('throws TIER_NOT_FOUND for an unknown id', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(null);
      await expect(service.retire(999)).rejects.toThrow(
        new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND),
      );
    });
  });

  describe('remove', () => {
    it('deletes an unlinked tier and its children', async () => {
      // Default mocks report 0 objective links + no OP usage → canDelete true.
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());

      await service.remove(2);

      const [id, transaction] = tierRepository.deleteWithChildren.mock.calls[0];
      expect(id).toBe(2);
      expect(transaction).toBe(mockTransaction);
      expect(mockTransaction.commit).toHaveBeenCalledTimes(1);
      expect(mockTransaction.rollback).not.toHaveBeenCalled();
    });

    it('blocks delete when tier is linked or used', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());
      // A linked objective (any status) makes the tier non-deletable → 277.
      objectiveService.countObjectivesByTierIds.mockResolvedValue(2);

      await expect(service.remove(2)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_LINKED_CANNOT_DELETE),
      );
      expect(tierRepository.deleteWithChildren).not.toHaveBeenCalled();

      // Any-year OP usage also blocks delete (unlike retire's active-year rule).
      objectiveService.countObjectivesByTierIds.mockResolvedValue(0);
      operationPlanService.getOpTierIdsInUse.mockResolvedValue(
        new Set<number>([2]),
      );
      await expect(service.remove(2)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_LINKED_CANNOT_DELETE),
      );

      // A retired tier is frozen — never deletable.
      operationPlanService.getOpTierIdsInUse.mockResolvedValue(
        new Set<number>(),
      );
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ isRetired: true }),
      );
      await expect(service.remove(2)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_LINKED_CANNOT_DELETE),
      );
      expect(tierRepository.deleteWithChildren).not.toHaveBeenCalled();
    });

    it('throws TIER_NOT_FOUND for an unknown id', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(null);
      await expect(service.remove(999)).rejects.toThrow(
        new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND),
      );
      expect(tierRepository.deleteWithChildren).not.toHaveBeenCalled();
    });
  });

  describe('reactivate', () => {
    it('reactivates a retired tier', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ isRetired: true }),
      );

      const entity = await service.reactivate(2);

      expect(tierRepository.setRetired).toHaveBeenCalledWith(2, false);
      expect(entity).toMatchObject({ id: 2 });
    });

    it('rejects reactivate on an active tier', async () => {
      // Not retired → 280, checked before any write.
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());

      await expect(service.reactivate(2)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_NOT_RETIRED),
      );
      expect(tierRepository.setRetired).not.toHaveBeenCalled();
    });

    it('reactivation does not touch objectives', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ isRetired: true }),
      );

      await service.reactivate(2);

      // Only the isRetired flag flips — no child/objective rows are rewritten
      // (reactivation never changes objectives' retired state).
      expect(tierRepository.setRetired).toHaveBeenCalledWith(2, false);
      expect(tierRepository.updateWithChildren).not.toHaveBeenCalled();
      expect(tierRepository.deleteWithChildren).not.toHaveBeenCalled();
    });

    it('throws TIER_NOT_FOUND for an unknown id', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(null);
      await expect(service.reactivate(999)).rejects.toThrow(
        new NotFoundException(TIER_ERROR_VOCABULARY.TIER_NOT_FOUND),
      );
      expect(tierRepository.setRetired).not.toHaveBeenCalled();
    });
  });
  // AOP-6912 — Tier management audit logs. Every event carries an empty
  // `metadata` bag: that is what keeps the log Platform-Admin only, since the
  // division/department/subsidiary scope clauses match on metadata ids.
  describe('audit logging', () => {
    it('logs Create with the tier name and org levels', async () => {
      tierRepository.createWithChildren.mockResolvedValue({ id: 42 });
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ id: 42, name: 'Regional Tier' }),
      );

      await service.create(
        {
          name: 'Regional Tier',
          organizationalLayer:
            EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
        } as CreateTierDto,
        PLATFORM_ADMIN,
      );

      expect(auditLogService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          actionType: EAuditAction.CREATE,
          entityType: EAuditEntity.TIER,
          entityId: 42,
          entityName: 'Regional Tier',
          actor: ACTOR_CONTEXT.actor,
          actorRoles: ACTOR_CONTEXT.actorRoles,
          metadata: {},
          snapshot: {
            name: 'Regional Tier',
            organizationalLayer:
              EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
          },
        }),
      );
    });

    it('logs Update with the current name and a name/org-level diff', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());

      await service.update(2, { name: 'Renamed' }, PLATFORM_ADMIN);

      // Org levels are diffed as their joined display labels, not raw enums,
      // so the Old/New columns render as text everywhere.
      expect(auditLogService.diffChanges).toHaveBeenCalledWith(
        {
          name: 'Tier 2',
          organizationalLayer: 'Function Reporting To Executive',
        },
        {
          name: 'Renamed',
          organizationalLayer: 'Function Reporting To Executive',
        },
        ['name', 'organizationalLayer'],
      );
      expect(auditLogService.logUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          entityType: EAuditEntity.TIER,
          entityId: 2,
          entityName: 'Renamed',
          metadata: {},
          changes: MOCK_CHANGES,
          snapshot: { name: 'Renamed' },
        }),
      );
    });

    it.each([
      ['retire', EAuditAction.RETIRE, false],
      ['reactivate', EAuditAction.REACTIVATE, true],
    ])(
      'logs %s with the tier snapshot',
      async (method, actionType, isRetired) => {
        tierRepository.findByIdWithRelations.mockResolvedValue(
          makeTier({ isRetired }),
        );

        await service[method as 'retire' | 'reactivate'](2, PLATFORM_ADMIN);

        expect(auditLogService.logAction).toHaveBeenCalledWith(
          expect.objectContaining({
            actionType,
            entityType: EAuditEntity.TIER,
            entityId: 2,
            entityName: 'Tier 2',
            metadata: {},
            snapshot: {
              name: 'Tier 2',
              organizationalLayer:
                EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
            },
          }),
        );
      },
    );

    it('logs Delete from the pre-delete row', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());

      await service.remove(2, PLATFORM_ADMIN);

      expect(auditLogService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({
          actionType: EAuditAction.DELETE,
          entityType: EAuditEntity.TIER,
          entityId: 2,
          entityName: 'Tier 2',
          snapshot: {
            name: 'Tier 2',
            organizationalLayer:
              EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
          },
        }),
      );
    });

    it('emits nothing when there is no session user', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(makeTier());

      await service.retire(2);

      expect(auditLogService.logAction).not.toHaveBeenCalled();
      expect(auditLogService.logUpdate).not.toHaveBeenCalled();
    });

    it('does not log a rejected mutation', async () => {
      tierRepository.findByIdWithRelations.mockResolvedValue(
        makeTier({ isRetired: true }),
      );

      await expect(service.retire(2, PLATFORM_ADMIN)).rejects.toThrow(
        new ConflictException(TIER_ERROR_VOCABULARY.TIER_ALREADY_RETIRED),
      );
      expect(auditLogService.logAction).not.toHaveBeenCalled();
    });
  });
});
