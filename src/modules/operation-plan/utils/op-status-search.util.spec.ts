import {
  OP_STATUS_LABELS,
  statusesMatchingLabel,
} from './op-status-search.util';
import { EOperationPlanStatus } from '../enums/operation-plan-status.enum';

/**
 * Unit tests for the OP status label search map (AOP-6898). The map translates
 * a typed-in display label (e.g. "Department Review") into the stored enum
 * value(s) so the OP list search can match status by what the user sees.
 */
describe('statusesMatchingLabel', () => {
  it('maps a partial status label to matching status enums', () => {
    expect(statusesMatchingLabel('dra')).toEqual([EOperationPlanStatus.DRAFT]);
  });

  it('is case-insensitive', () => {
    expect(statusesMatchingLabel('DRAFT')).toEqual([
      EOperationPlanStatus.DRAFT,
    ]);
  });

  it('matches every status whose label contains the term (OR semantics)', () => {
    // "review" is a substring of five distinct *_review labels
    const result = statusesMatchingLabel('review');

    expect(result).toEqual(
      expect.arrayContaining([
        EOperationPlanStatus.DEPARTMENT_REVIEW,
        EOperationPlanStatus.DIVISION_REVIEW,
        EOperationPlanStatus.SUBSIDIARY_REVIEW,
        EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
        EOperationPlanStatus.EXECUTIVE_REVIEW,
      ]),
    );
    expect(result).toHaveLength(5);
    expect(result).not.toContain(EOperationPlanStatus.DRAFT);
  });

  it('returns an empty array when no label matches', () => {
    expect(statusesMatchingLabel('zzz')).toEqual([]);
  });

  it('returns an empty array for an empty / whitespace term', () => {
    expect(statusesMatchingLabel('')).toEqual([]);
    expect(statusesMatchingLabel('   ')).toEqual([]);
  });

  it('has a label for every EOperationPlanStatus value (no unsearchable status)', () => {
    const enumValues = Object.values(EOperationPlanStatus);
    const mapped = Object.keys(OP_STATUS_LABELS);

    expect(mapped.sort()).toEqual([...enumValues].sort());
  });
});
