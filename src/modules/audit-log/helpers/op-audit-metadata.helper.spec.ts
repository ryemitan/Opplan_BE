import { EOperationPlanEntityType } from '../../../common/enums/operation-plan.enum';
import { buildOpAuditMetadata } from './op-audit-metadata.helper';

describe('buildOpAuditMetadata', () => {
  it('includes divisionId for Division OP plans', () => {
    expect(
      buildOpAuditMetadata({
        entityType: EOperationPlanEntityType.DIVISION,
        entityId: 3,
        _id: 'op-1',
      }),
    ).toEqual({
      opPlanId: 'op-1',
      divisionId: 3,
    });
  });

  it('includes departmentId for Department OP plans', () => {
    expect(
      buildOpAuditMetadata({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        entityId: 11,
        id: 'op-2',
      }),
    ).toEqual({
      opPlanId: 'op-2',
      departmentId: 11,
    });
  });

  it('includes subsidiaryId for Subsidiary OP plans', () => {
    expect(
      buildOpAuditMetadata({
        entityType: EOperationPlanEntityType.SUBSIDIARY,
        entityId: 7,
        _id: 'op-3',
      }),
    ).toEqual({
      opPlanId: 'op-3',
      subsidiaryId: 7,
    });
  });

  it('includes only opPlanId when entity type is not scoped', () => {
    expect(
      buildOpAuditMetadata({
        entityId: 1,
        _id: 'op-4',
      }),
    ).toEqual({
      opPlanId: 'op-4',
    });
  });
});
