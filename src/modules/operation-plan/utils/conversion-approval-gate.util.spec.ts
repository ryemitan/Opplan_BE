import { EOperationPlanStatus } from '../enums/operation-plan-status.enum';
import {
  CONVERSION_GATE_ALLOWED_STATUSES,
  findBlockingConversionPlans,
  IConversionGatePlan,
} from './conversion-approval-gate.util';

describe('findBlockingConversionPlans', () => {
  const CURRENT_YEAR = 2026;

  it('flags a current-year unapproved plan as blocking', () => {
    const plans: IConversionGatePlan[] = [
      { year: CURRENT_YEAR, status: EOperationPlanStatus.DRAFT },
    ];

    const blocking = findBlockingConversionPlans(plans, CURRENT_YEAR);

    expect(blocking).toEqual(plans);
  });

  it('flags a future-year plan still in a review status as blocking', () => {
    const plans: IConversionGatePlan[] = [
      {
        year: CURRENT_YEAR + 1,
        status: EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
      },
    ];

    const blocking = findBlockingConversionPlans(plans, CURRENT_YEAR);

    expect(blocking).toHaveLength(1);
  });

  it('passes when all current and future plans are in an approved status', () => {
    const plans: IConversionGatePlan[] = [
      { year: CURRENT_YEAR, status: EOperationPlanStatus.CLEARED },
      { year: CURRENT_YEAR + 1, status: EOperationPlanStatus.EXECUTIVE_REVIEW },
      { year: CURRENT_YEAR + 2, status: EOperationPlanStatus.APPROVED },
    ];

    const blocking = findBlockingConversionPlans(plans, CURRENT_YEAR);

    expect(blocking).toHaveLength(0);
  });

  it('ignores past-year plans regardless of status', () => {
    const plans: IConversionGatePlan[] = [
      { year: CURRENT_YEAR - 1, status: EOperationPlanStatus.DRAFT },
      {
        year: CURRENT_YEAR - 5,
        status: EOperationPlanStatus.DEPARTMENT_REVIEW,
      },
    ];

    const blocking = findBlockingConversionPlans(plans, CURRENT_YEAR);

    expect(blocking).toHaveLength(0);
  });

  // AOP-6910 AC 2.b/3.a — the upgrade direction widens to every year.

  it('ignores past-year plans by default', () => {
    const plans: IConversionGatePlan[] = [
      { year: CURRENT_YEAR - 2, status: EOperationPlanStatus.DRAFT },
    ];

    // Explicit `false` and the omitted argument must behave identically — the
    // P5 demotion gate relies on the default staying narrow.
    expect(findBlockingConversionPlans(plans, CURRENT_YEAR)).toHaveLength(0);
    expect(
      findBlockingConversionPlans(plans, CURRENT_YEAR, false),
    ).toHaveLength(0);
  });

  it('blocks a past-year plan when includePastYears is set', () => {
    const pastDraft: IConversionGatePlan = {
      year: CURRENT_YEAR - 2,
      status: EOperationPlanStatus.DRAFT,
    };

    const blocking = findBlockingConversionPlans(
      [pastDraft],
      CURRENT_YEAR,
      true,
    );

    expect(blocking).toEqual([pastDraft]);
  });

  it('still lets an approved past-year plan through when includePastYears is set', () => {
    const plans: IConversionGatePlan[] = [
      { year: CURRENT_YEAR - 3, status: EOperationPlanStatus.APPROVED },
      { year: CURRENT_YEAR - 1, status: EOperationPlanStatus.CLEARED },
    ];

    expect(findBlockingConversionPlans(plans, CURRENT_YEAR, true)).toHaveLength(
      0,
    );
  });

  it('returns past and current blockers together when includePastYears is set', () => {
    const pastBlocker: IConversionGatePlan = {
      year: CURRENT_YEAR - 4,
      status: EOperationPlanStatus.DEPARTMENT_REVIEW,
    };
    const currentBlocker: IConversionGatePlan = {
      year: CURRENT_YEAR,
      status: EOperationPlanStatus.DRAFT,
    };
    const plans: IConversionGatePlan[] = [
      pastBlocker,
      { year: CURRENT_YEAR - 1, status: EOperationPlanStatus.APPROVED },
      currentBlocker,
    ];

    expect(findBlockingConversionPlans(plans, CURRENT_YEAR, true)).toEqual([
      pastBlocker,
      currentBlocker,
    ]);
  });

  it('passes when the entity has no plans', () => {
    expect(findBlockingConversionPlans([], CURRENT_YEAR)).toHaveLength(0);
  });

  it('returns only the blocking plans from a mixed set', () => {
    const blockingPlan: IConversionGatePlan = {
      year: CURRENT_YEAR,
      status: EOperationPlanStatus.DIVISION_REVIEW,
    };
    const plans: IConversionGatePlan[] = [
      { year: CURRENT_YEAR - 1, status: EOperationPlanStatus.DRAFT }, // past — ignored
      { year: CURRENT_YEAR, status: EOperationPlanStatus.APPROVED }, // approved — ok
      blockingPlan, // current + unapproved — blocks
    ];

    const blocking = findBlockingConversionPlans(plans, CURRENT_YEAR);

    expect(blocking).toEqual([blockingPlan]);
  });

  it('allows exactly the Cleared / Executive Review / Approved statuses', () => {
    expect(CONVERSION_GATE_ALLOWED_STATUSES).toEqual([
      EOperationPlanStatus.CLEARED,
      EOperationPlanStatus.EXECUTIVE_REVIEW,
      EOperationPlanStatus.APPROVED,
    ]);
  });
});
