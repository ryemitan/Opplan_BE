import { OperationalPlanReviewService } from './operational-plan-review.service';
import { EOperationPlanStatus } from '../operation-plan/enums/operation-plan-status.enum';
import { EOperationPlanEntityType } from '../../common/enums/operation-plan.enum';
import { OperationPlan } from '../../common/database/schemas/operation-plan.schema';

/**
 * Slim unit tests for `getPreviousStatusForRecall`.
 *
 * The service has 16+ constructor deps, but `getPreviousStatusForRecall` only
 * touches `departmentRepository`/`divisionRepository`/`subsidiaryRepository`,
 * so we instantiate the service via `Object.create(prototype)` and attach
 * only the mocks the method uses. This keeps the test focused on the bug
 * (Bug 1: PA recall must go to DRAFT for previous-year simplified-review plans).
 */
describe('OperationalPlanReviewService.getPreviousStatusForRecall', () => {
  const CURRENT_YEAR = new Date().getFullYear();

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
});
