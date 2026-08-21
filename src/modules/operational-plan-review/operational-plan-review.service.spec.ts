import { OperationalPlanReviewService } from './operational-plan-review.service';
import { EOperationPlanStatus } from '../operation-plan/enums/operation-plan-status.enum';
import { EOperationPlanEntityType } from '../../common/enums/operation-plan.enum';
import { OperationPlan } from '../../common/database/schemas/operation-plan.schema';
import { EOperationalPlanReviewStage } from './enums/operational-plan-review-stage.enum';
import { User } from '../../common/database/models/user.model';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '../../common/error-vocabularies/operation-plan-review.error.vocabulary';

/**
 * Slim unit tests for the previous-year (simplified review) routing in
 * `OperationalPlanReviewService`. The service has 16+ constructor deps, so each
 * suite instantiates it via `Object.create(prototype)` and attaches only the
 * mocks the method under test actually touches.
 *
 * Coverage:
 *  - `getPreviousStatusForRecall`: Bug 1 (PA recall -> DRAFT for previous-year)
 *    plus extended scope (DIV/DEPT/SUB recall -> DRAFT for previous-year, even
 *    when a department/division/subsidiary id is set). Current-year behavior is
 *    locked in.
 *  - `getPreviousDocumentStatus`: same previous-year simplification on the
 *    reject path; covers the EXECUTIVE_REVIEW case that previously routed to
 *    org-level review and triggered the `Cannot read properties of null
 *    (reading 'reviewerId')` 500 in `rejectOpReview`.
 *  - `rejectOpReview`: previous-year EXEC reject no longer crashes, the plan
 *    transitions to DRAFT, `approvedByUser` is cleared, and `setApprovedBy` is
 *    never invoked with a null review. Current-year EXEC reject still performs
 *    the two-step walk-back through the PA review.
 */
describe('OperationalPlanReviewService — previous-year reject/recall routing', () => {
  const CURRENT_YEAR = new Date().getFullYear();

  describe('getPreviousStatusForRecall', () => {
    const buildService = (
      overrides: {
        department?: { divisionId?: number };
      } = {},
    ) => {
      const service = Object.create(
        OperationalPlanReviewService.prototype,
      ) as OperationalPlanReviewService;
      (service as any).departmentRepository = {
        findOne: jest.fn().mockResolvedValue({
          divisionId: overrides.department?.divisionId ?? null,
        }),
      };
      (service as any).divisionRepository = {
        findOne: jest.fn().mockResolvedValue({}),
      };
      return service;
    };

    const buildDocument = (
      overrides: Partial<OperationPlan> = {},
    ): OperationPlan =>
      ({
        year: CURRENT_YEAR,
        status: EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: 5,
        ...overrides,
      }) as OperationPlan;

    describe('PA review (Bug 1 regression scope)', () => {
      it('returns DRAFT for a previous-year DEPARTMENT plan (simplified review)', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({ year: CURRENT_YEAR - 1 });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for a previous-year DIVISION plan (simplified review)', async () => {
        const service = buildService();
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          entityType: EOperationPlanEntityType.DIVISION,
        });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for a previous-year SUBSIDIARY plan (simplified review)', async () => {
        const service = buildService();
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
        });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DIVISION_REVIEW for a current-year DEPARTMENT plan under a division (existing behavior preserved)', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({ year: CURRENT_YEAR });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DIVISION_REVIEW);
      });

      it('returns DEPARTMENT_REVIEW for a current-year DEPARTMENT plan not under a division (existing behavior preserved)', async () => {
        const service = buildService({ department: {} });
        const document = buildDocument({ year: CURRENT_YEAR });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DEPARTMENT_REVIEW);
      });

      it('returns SUBSIDIARY_REVIEW for a current-year SUBSIDIARY plan (existing behavior preserved)', async () => {
        const service = buildService();
        const document = buildDocument({
          year: CURRENT_YEAR,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
        });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.SUBSIDIARY_REVIEW);
      });
    });

    describe('Org-level review (previous-year stuck-plan recovery)', () => {
      it('returns DRAFT for a previous-year DEPARTMENT plan stuck in DIVISION_REVIEW (was stepping to DEPT_REVIEW)', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.DIVISION_REVIEW,
        });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for a previous-year plan stuck in DEPARTMENT_REVIEW', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.DEPARTMENT_REVIEW,
        });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for a previous-year plan stuck in SUBSIDIARY_REVIEW', async () => {
        const service = buildService();
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.SUBSIDIARY_REVIEW,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
        });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('preserves DEPARTMENT_REVIEW for a current-year DEPARTMENT plan in DIVISION_REVIEW with departmentId (existing behavior)', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR,
          status: EOperationPlanStatus.DIVISION_REVIEW,
        });

        const result = await service.getPreviousStatusForRecall(document);

        expect(result).toBe(EOperationPlanStatus.DEPARTMENT_REVIEW);
      });
    });
  });

  describe('getPreviousDocumentStatus', () => {
    const buildService = (
      overrides: {
        department?: { divisionId?: number; clusterId?: number };
        division?: { clusterId?: number };
        subsidiary?: { clusterId?: number };
      } = {},
    ) => {
      const service = Object.create(
        OperationalPlanReviewService.prototype,
      ) as OperationalPlanReviewService;
      (service as any).departmentRepository = {
        findOne: jest.fn().mockResolvedValue({
          divisionId: overrides.department?.divisionId ?? null,
          clusterId: overrides.department?.clusterId ?? null,
        }),
      };
      (service as any).divisionRepository = {
        findOne: jest.fn().mockResolvedValue({
          clusterId: overrides.division?.clusterId ?? null,
        }),
      };
      (service as any).subsidiaryRepository = {
        findOne: jest.fn().mockResolvedValue({
          clusterId: overrides.subsidiary?.clusterId ?? null,
        }),
      };
      return service;
    };

    const buildDocument = (
      overrides: Partial<OperationPlan> = {},
    ): OperationPlan =>
      ({
        year: CURRENT_YEAR,
        status: EOperationPlanStatus.EXECUTIVE_REVIEW,
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: 5,
        ...overrides,
      }) as OperationPlan;

    describe('previous-year (simplified review) -> DRAFT', () => {
      it('returns DRAFT for EXECUTIVE_REVIEW even when divisionId is set (regression of the 500 routing)', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.EXECUTIVE_REVIEW,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for DIVISION_REVIEW even when departmentId is set', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.DIVISION_REVIEW,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for PLATFORM_ADMINISTRATOR_REVIEW', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for DEPARTMENT_REVIEW', async () => {
        const service = buildService();
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.DEPARTMENT_REVIEW,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });

      it('returns DRAFT for SUBSIDIARY_REVIEW', async () => {
        const service = buildService();
        const document = buildDocument({
          year: CURRENT_YEAR - 1,
          status: EOperationPlanStatus.SUBSIDIARY_REVIEW,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });
    });

    describe('current-year (existing behavior preserved)', () => {
      it('returns DIVISION_REVIEW for a current-year EXECUTIVE_REVIEW DEPARTMENT plan under a division', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR,
          status: EOperationPlanStatus.EXECUTIVE_REVIEW,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DIVISION_REVIEW);
      });

      it('returns DEPARTMENT_REVIEW for a current-year DIVISION_REVIEW DEPARTMENT plan with departmentId', async () => {
        const service = buildService({ department: { divisionId: 10 } });
        const document = buildDocument({
          year: CURRENT_YEAR,
          status: EOperationPlanStatus.DIVISION_REVIEW,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DEPARTMENT_REVIEW);
      });

      it('returns DRAFT for a current-year DEPARTMENT_REVIEW plan', async () => {
        const service = buildService();
        const document = buildDocument({
          year: CURRENT_YEAR,
          status: EOperationPlanStatus.DEPARTMENT_REVIEW,
        });

        const result = await service.getPreviousDocumentStatus(document);

        expect(result).toBe(EOperationPlanStatus.DRAFT);
      });
    });
  });

  describe('rejectOpReview', () => {
    type RejectMocks = {
      service: OperationalPlanReviewService;
      transaction: { commit: jest.Mock; rollback: jest.Mock };
      review: {
        id: string;
        previousReviewId: string | null;
        reviewStage: EOperationalPlanReviewStage;
        update: jest.Mock;
      };
      linkedReview?: {
        id: string;
        previousReviewId: string | null;
        update: jest.Mock;
      };
      reviewBeforeLinkedReview?: {
        id: string;
        update: jest.Mock;
      };
      document: OperationPlan;
      operationPlanUpdate: jest.Mock;
      findReview: jest.Mock;
      sendRejectNotification: jest.Mock;
      setApprovedBy: jest.SpyInstance;
    };

    const buildRejectMocks = (opts: {
      documentYear: number;
      documentStatus: EOperationPlanStatus;
      reviewStage: EOperationalPlanReviewStage;
      reviewPreviousReviewId?: string | null;
      linkedReviewPreviousReviewId?: string | null;
    }): RejectMocks => {
      const transaction = { commit: jest.fn(), rollback: jest.fn() };

      const document = {
        _id: 'doc-1',
        year: opts.documentYear,
        status: opts.documentStatus,
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: 5,
      } as unknown as OperationPlan;

      const review = {
        id: 'review-current',
        previousReviewId: opts.reviewPreviousReviewId ?? null,
        reviewStage: opts.reviewStage,
        update: jest.fn().mockResolvedValue(undefined),
      };

      const linkedReview = opts.reviewPreviousReviewId
        ? {
            id: opts.reviewPreviousReviewId,
            previousReviewId: opts.linkedReviewPreviousReviewId ?? null,
            update: jest.fn().mockResolvedValue(undefined),
          }
        : undefined;

      const reviewBeforeLinkedReview = opts.linkedReviewPreviousReviewId
        ? {
            id: opts.linkedReviewPreviousReviewId,
            update: jest.fn().mockResolvedValue(undefined),
          }
        : undefined;

      const findReview = jest.fn().mockImplementation(({ where }: any) => {
        if (where?.documentId) return Promise.resolve(review);
        if (linkedReview && where?.id === linkedReview.id) {
          return Promise.resolve(linkedReview);
        }
        if (
          reviewBeforeLinkedReview &&
          where?.id === reviewBeforeLinkedReview.id
        ) {
          return Promise.resolve(reviewBeforeLinkedReview);
        }
        return Promise.resolve(null);
      });

      const operationPlanUpdate = jest.fn().mockResolvedValue(undefined);
      const sendRejectNotification = jest.fn().mockResolvedValue(undefined);

      const service = Object.create(
        OperationalPlanReviewService.prototype,
      ) as OperationalPlanReviewService;

      (service as any).sequelize = {
        transaction: jest.fn().mockResolvedValue(transaction),
      };
      (service as any).operationPlanRepository = {
        findOne: jest.fn().mockResolvedValue(document),
        update: operationPlanUpdate,
      };
      (service as any).operationalPlanReviewRepository = {
        findReview,
      };
      (service as any).departmentRepository = {
        findOne: jest.fn().mockResolvedValue({
          divisionId: 10,
          clusterId: 100,
        }),
      };
      (service as any).divisionRepository = {
        findOne: jest.fn().mockResolvedValue({ clusterId: 100 }),
      };
      (service as any).subsidiaryRepository = {
        findOne: jest.fn().mockResolvedValue({ clusterId: 100 }),
      };
      (service as any).auditActorContext = {
        forUser: jest.fn().mockResolvedValue(null),
      };
      (service as any).auditLogService = {
        logAction: jest.fn(),
      };

      jest
        .spyOn(service as any, 'checkIfUserCanApproveRejectOp')
        .mockResolvedValue(undefined);
      const setApprovedBy = jest
        .spyOn(service as any, 'setApprovedBy')
        .mockResolvedValue(undefined);
      jest
        .spyOn(service as any, 'sendRejectNotification')
        .mockImplementation(sendRejectNotification);

      return {
        service,
        transaction,
        review,
        linkedReview,
        reviewBeforeLinkedReview,
        document,
        operationPlanUpdate,
        findReview,
        sendRejectNotification,
        setApprovedBy,
      };
    };

    const user = { id: 1 } as unknown as User;

    it('previous-year EXECUTIVE_REVIEW reject does not throw, sets DRAFT, clears approvedByUser, and never calls setApprovedBy with null', async () => {
      const mocks = buildRejectMocks({
        documentYear: CURRENT_YEAR - 1,
        documentStatus: EOperationPlanStatus.EXECUTIVE_REVIEW,
        reviewStage: EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
        // Simplified flow: PA review is the only prior row; its previousReviewId is null.
        reviewPreviousReviewId: 'review-pa',
        linkedReviewPreviousReviewId: null,
      });

      await expect(
        mocks.service.rejectOpReview('doc-1', user),
      ).resolves.toBeUndefined();

      expect(mocks.operationPlanUpdate).toHaveBeenCalledWith('doc-1', {
        approvedByUser: null,
      });
      expect(mocks.operationPlanUpdate).toHaveBeenCalledWith('doc-1', {
        status: EOperationPlanStatus.DRAFT,
      });
      expect(mocks.setApprovedBy).not.toHaveBeenCalled();
      expect(mocks.sendRejectNotification).not.toHaveBeenCalled();
      expect(mocks.transaction.commit).toHaveBeenCalled();
      expect(mocks.transaction.rollback).not.toHaveBeenCalled();
    });

    it('previous-year DEPARTMENT_REVIEW reject routes to DRAFT, clears approvedByUser, skips notification', async () => {
      const mocks = buildRejectMocks({
        documentYear: CURRENT_YEAR - 1,
        documentStatus: EOperationPlanStatus.DEPARTMENT_REVIEW,
        reviewStage: EOperationalPlanReviewStage.DEPARTMENT_REVIEW,
        reviewPreviousReviewId: null,
      });

      await expect(
        mocks.service.rejectOpReview('doc-1', user),
      ).resolves.toBeUndefined();

      expect(mocks.operationPlanUpdate).toHaveBeenCalledWith('doc-1', {
        approvedByUser: null,
      });
      expect(mocks.operationPlanUpdate).toHaveBeenCalledWith('doc-1', {
        status: EOperationPlanStatus.DRAFT,
      });
      expect(mocks.setApprovedBy).not.toHaveBeenCalled();
      expect(mocks.sendRejectNotification).not.toHaveBeenCalled();
    });

    it('current-year EXECUTIVE_REVIEW reject still walks back two review rows and reopens the prior review (existing behavior preserved)', async () => {
      const mocks = buildRejectMocks({
        documentYear: CURRENT_YEAR,
        documentStatus: EOperationPlanStatus.EXECUTIVE_REVIEW,
        reviewStage: EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
        reviewPreviousReviewId: 'review-pa',
        linkedReviewPreviousReviewId: 'review-div',
      });

      await expect(
        mocks.service.rejectOpReview('doc-1', user),
      ).resolves.toBeUndefined();

      expect(mocks.setApprovedBy).toHaveBeenCalledTimes(1);
      const [reviewArg] = mocks.setApprovedBy.mock.calls[0];
      expect(reviewArg).toBe(mocks.reviewBeforeLinkedReview);
      expect(mocks.reviewBeforeLinkedReview!.update).toHaveBeenCalledWith(
        expect.objectContaining({ status: expect.any(String) }),
        { transaction: mocks.transaction },
      );
      expect(mocks.operationPlanUpdate).toHaveBeenCalledWith('doc-1', {
        status: EOperationPlanStatus.DIVISION_REVIEW,
      });
      expect(mocks.sendRejectNotification).toHaveBeenCalled();
    });
  });
});

/**
 * AOP-6910 AC 10.a.iii.1 — reopening an approved plan whose owning entity has
 * been archived is blocked. Same `Object.create(prototype)` construction as the
 * routing suites below.
 */
describe('OperationalPlanReviewService — reopen archived-entity guard (AOP-6910)', () => {
  const buildService = (overrides: { archived?: boolean } = {}) => {
    const service = Object.create(
      OperationalPlanReviewService.prototype,
    ) as OperationalPlanReviewService;

    const mocks = {
      operationPlanRepository: {
        findOne: jest.fn().mockResolvedValue({
          _id: { toString: () => 'op-1' },
          status: EOperationPlanStatus.APPROVED,
          entityType: EOperationPlanEntityType.DEPARTMENT,
          entityId: 7,
        }),
        update: jest.fn().mockResolvedValue(undefined),
      },
      operationPlanService: {
        belongsToArchivedEntity: jest
          .fn()
          .mockResolvedValue(overrides.archived ?? false),
        saveOpPdf: jest.fn().mockResolvedValue(undefined),
      },
      sendReopenNotification: jest.fn().mockResolvedValue(undefined),
      logOpPlanAction: jest.fn().mockResolvedValue(undefined),
      logger: { error: jest.fn() },
    };

    Object.assign(service, mocks);
    return { service, mocks };
  };

  const user = { id: 1, token: 'tok' } as unknown as User;

  it('blocks reopen for an archived department plan', async () => {
    const { service, mocks } = buildService({ archived: true });

    await expect(service.reopenDocument('op-1', user)).rejects.toMatchObject({
      response: { error_code: 283 },
    });

    expect(
      mocks.operationPlanService.belongsToArchivedEntity,
    ).toHaveBeenCalledWith(EOperationPlanEntityType.DEPARTMENT, 7);
    // The plan must stay APPROVED — no status write, no notification, no audit.
    expect(mocks.operationPlanRepository.update).not.toHaveBeenCalled();
    expect(mocks.sendReopenNotification).not.toHaveBeenCalled();
    expect(mocks.logOpPlanAction).not.toHaveBeenCalled();
  });

  it('reopens an active-entity plan', async () => {
    const { service, mocks } = buildService({ archived: false });

    await service.reopenDocument('op-1', user);

    expect(mocks.operationPlanRepository.update).toHaveBeenCalledWith(
      expect.anything(),
      { status: EOperationPlanStatus.DRAFT },
    );
    expect(mocks.sendReopenNotification).toHaveBeenCalled();
    expect(mocks.logOpPlanAction).toHaveBeenCalled();
  });

  it('checks the archived guard only after the APPROVED check', async () => {
    // A non-approved plan must still fail with CANNOT_REOPEN_OP, so an archived
    // DRAFT plan reports the status problem rather than the archive one.
    const { service, mocks } = buildService({ archived: true });
    mocks.operationPlanRepository.findOne.mockResolvedValue({
      _id: { toString: () => 'op-2' },
      status: EOperationPlanStatus.DRAFT,
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: 7,
    });

    await expect(service.reopenDocument('op-2', user)).rejects.toMatchObject({
      response: {
        error_code:
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_OP.error_code,
      },
    });
    expect(
      mocks.operationPlanService.belongsToArchivedEntity,
    ).not.toHaveBeenCalled();
  });

  it('pins the archived-reopen vocabulary entry', async () => {
    const { service } = buildService({ archived: true });

    await expect(service.reopenDocument('op-1', user)).rejects.toMatchObject({
      response:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP,
    });
  });
});

/**
 * AOP-6910 AC 10.a.iii.1 — the recall path needs the same freeze as reopen.
 * It is reachable because EXECUTIVE_REVIEW is an allowed conversion-gate status
 * (`CONVERSION_GATE_ALLOWED_STATUSES`), so an entity can be archived while one
 * of its plans still has an open review row the requester could recall. Recall
 * does not route through `checkOPermissions`, so nothing else blocks it.
 */
describe('OperationalPlanReviewService — recall archived-entity guard (AOP-6910)', () => {
  const buildService = (overrides: { archived?: boolean } = {}) => {
    const service = Object.create(
      OperationalPlanReviewService.prototype,
    ) as OperationalPlanReviewService;

    const tx = { commit: jest.fn(), rollback: jest.fn() };
    const mocks = {
      sequelize: { transaction: jest.fn().mockResolvedValue(tx) },
      operationPlanRepository: {
        findOne: jest.fn().mockResolvedValue({
          _id: { toString: () => 'op-1' },
          status: EOperationPlanStatus.EXECUTIVE_REVIEW,
          entityType: EOperationPlanEntityType.DEPARTMENT,
          entityId: 7,
        }),
      },
      operationPlanService: {
        belongsToArchivedEntity: jest
          .fn()
          .mockResolvedValue(overrides.archived ?? false),
      },
      operationalPlanReviewRepository: { findAll: jest.fn() },
      tx,
    };

    Object.assign(service, mocks);
    return { service, mocks };
  };

  const user = { id: 1 } as unknown as User;

  it('blocks recall for an archived-entity plan in Executive Review', async () => {
    const { service, mocks } = buildService({ archived: true });

    await expect(service.recallDocument('op-1', user)).rejects.toMatchObject({
      response:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP,
    });

    // Guard fires before the review lookup, so nothing is walked back.
    expect(
      mocks.operationalPlanReviewRepository.findAll,
    ).not.toHaveBeenCalled();
    expect(mocks.tx.rollback).toHaveBeenCalled();
    expect(mocks.tx.commit).not.toHaveBeenCalled();
  });

  it('lets recall proceed for a live entity', async () => {
    const { service, mocks } = buildService({ archived: false });
    // Past the guard the method continues into the review lookup; failing there
    // is fine — this only asserts the archived check did not short-circuit it.
    mocks.operationalPlanReviewRepository.findAll.mockRejectedValue(
      new Error('reached the review lookup'),
    );

    await expect(service.recallDocument('op-1', user)).rejects.toThrow();

    expect(
      mocks.operationPlanService.belongsToArchivedEntity,
    ).toHaveBeenCalledWith(EOperationPlanEntityType.DEPARTMENT, 7);
    expect(mocks.operationalPlanReviewRepository.findAll).toHaveBeenCalled();
  });
});
