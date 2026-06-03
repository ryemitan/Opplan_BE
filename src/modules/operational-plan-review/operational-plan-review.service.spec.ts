import { OperationalPlanReviewService } from './operational-plan-review.service';
import { EOperationPlanStatus } from '../operation-plan/enums/operation-plan-status.enum';
import { EOperationPlanEntityType } from '../../common/enums/operation-plan.enum';
import { OperationPlan } from '../../common/database/schemas/operation-plan.schema';
import { EOperationalPlanReviewStage } from './enums/operational-plan-review-stage.enum';
import { User } from '../../common/database/models/user.model';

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
