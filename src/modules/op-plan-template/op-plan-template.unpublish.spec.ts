import { BadRequestException, ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { EOpPlanTemplateStatus } from './enums/op-plan-template-status.enum';
import { EAuditAction } from '../audit-log/enums/audit-action.enum';
import { EAuditEntity } from '../audit-log/enums/audit-entity.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '../../common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Unit tests for Unpublish (AOP-6678): the freeze guard (block when OP Plans
 * exist), the not-published guard, the status/year flip, and the UNPUBLISH
 * audit emit. Repo, audit, and the cross-module OperationPlanService are mocked.
 */
describe('OpPlanTemplateService — unpublish (AOP-6678)', () => {
  let repo: any;
  let redis: any;
  let auditLog: any;
  let auditActor: any;
  let operationPlan: any;
  let service: OpPlanTemplateService;

  const user = { id: 7, firstName: 'Ihor', lastName: 'S' } as any;
  const actor = { id: 7, firstName: 'Ihor', lastName: 'S' };

  const publishedDoc = (over: Record<string, unknown> = {}) => ({
    _id: 'tid',
    name: 'Published T',
    status: EOpPlanTemplateStatus.PUBLISHED,
    year: 2027,
    sections: [],
    ...over,
  });

  beforeEach(() => {
    repo = {
      findById: jest.fn().mockResolvedValue(publishedDoc()),
      updateById: jest
        .fn()
        .mockImplementation((_id, patch) =>
          Promise.resolve({ ...publishedDoc(), ...patch }),
        ),
      findAll: jest.fn(),
    };
    redis = {
      getTemplateEditLock: jest.fn().mockResolvedValue(null),
      getTemplateEditLocks: jest.fn().mockResolvedValue(new Map()),
    };
    auditLog = { logAction: jest.fn() };
    auditActor = {
      forUser: jest.fn().mockResolvedValue({ actor, actorRoles: ['PA'] }),
    };
    operationPlan = {
      countOpPlansByTemplateId: jest.fn().mockResolvedValue(0),
      countLegacyOpPlansByYear: jest.fn().mockResolvedValue(0),
      getTemplateIdsWithOpPlans: jest.fn().mockResolvedValue(new Set<string>()),
    };
    service = new OpPlanTemplateService(
      repo,
      redis,
      auditLog,
      auditActor,
      operationPlan,
    );
  });

  it('flips status to Unpublished and clears the year', async () => {
    const result = await service.unpublish('tid', user);

    expect(repo.updateById).toHaveBeenCalledWith(
      'tid',
      expect.objectContaining({
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
      }),
    );
    expect(result.status).toBe(EOpPlanTemplateStatus.UNPUBLISHED);
    expect(result.year).toBeNull();
  });

  it('throws TEMPLATE_NOT_PUBLISHED / TEMPLATE_HAS_OP_PLANS', async () => {
    // already Unpublished → 400, and the freeze guard is never consulted
    repo.findById.mockResolvedValue(
      publishedDoc({ status: EOpPlanTemplateStatus.UNPUBLISHED }),
    );
    await expect(service.unpublish('tid', user)).rejects.toThrow(
      BadRequestException,
    );
    expect(operationPlan.countOpPlansByTemplateId).not.toHaveBeenCalled();
    expect(repo.updateById).not.toHaveBeenCalled();

    // ≥1 created OP Plan → 409, no write
    repo.findById.mockResolvedValue(publishedDoc());
    operationPlan.countOpPlansByTemplateId.mockResolvedValue(3);
    await expect(service.unpublish('tid', user)).rejects.toThrow(
      ConflictException,
    );
    expect(repo.updateById).not.toHaveBeenCalled();
  });

  describe('default year-template freeze (AOP-6678 bugfix)', () => {
    it('blocks unpublish while legacy OP plans exist for the default template year', async () => {
      repo.findById.mockResolvedValue(
        publishedDoc({ isDefault: true, year: 2024 }),
      );
      operationPlan.countOpPlansByTemplateId.mockResolvedValue(0);
      operationPlan.countLegacyOpPlansByYear.mockResolvedValue(17);

      await expect(service.unpublish('tid', user)).rejects.toThrow(
        new ConflictException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_HAS_OP_PLANS,
        ),
      );
      expect(operationPlan.countLegacyOpPlansByYear).toHaveBeenCalledWith(2024);
      expect(repo.updateById).not.toHaveBeenCalled();
    });

    it('allows unpublish of a default template when no legacy plans exist for its year', async () => {
      repo.findById.mockResolvedValue(
        publishedDoc({ isDefault: true, year: 2024 }),
      );
      operationPlan.countLegacyOpPlansByYear.mockResolvedValue(0);

      await service.unpublish('tid', user);

      expect(operationPlan.countLegacyOpPlansByYear).toHaveBeenCalledWith(2024);
      expect(repo.updateById).toHaveBeenCalledWith(
        'tid',
        expect.objectContaining({
          status: EOpPlanTemplateStatus.UNPUBLISHED,
          year: null,
        }),
      );
    });

    it('does not apply the year-freeze to non-default templates', async () => {
      repo.findById.mockResolvedValue(
        publishedDoc({ isDefault: false, year: 2024 }),
      );
      operationPlan.countLegacyOpPlansByYear.mockResolvedValue(17);

      await service.unpublish('tid', user);

      expect(operationPlan.countLegacyOpPlansByYear).not.toHaveBeenCalled();
      expect(repo.updateById).toHaveBeenCalled();
    });
  });

  it('emits an UNPUBLISH audit log', async () => {
    await service.unpublish('tid', user);

    expect(auditLog.logAction).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: 'tid',
        entityName: 'Published T',
        actionType: EAuditAction.UNPUBLISH,
        snapshot: { templateName: 'Published T' },
      }),
    );
    // Platform-Admin-only visibility: no org-scoped metadata stamped.
    const payload = auditLog.logAction.mock.calls[0][0];
    expect(payload.metadata).toBeUndefined();
  });

  it('populates hasCreatedOpPlans on list and detail', async () => {
    // list: batched set → true for matched ids, false otherwise
    repo.findAll.mockResolvedValue({
      rows: [{ id: 'a' }, { id: 'b' }],
      count: 2,
    });
    operationPlan.getTemplateIdsWithOpPlans.mockResolvedValue(new Set(['a']));

    const list = await service.findAll({} as never);
    expect(operationPlan.getTemplateIdsWithOpPlans).toHaveBeenCalledWith([
      'a',
      'b',
    ]);
    expect(list.rows.find((r) => r.id === 'a')?.hasCreatedOpPlans).toBe(true);
    expect(list.rows.find((r) => r.id === 'b')?.hasCreatedOpPlans).toBe(false);

    // detail: single count > 0 → true
    operationPlan.countOpPlansByTemplateId.mockResolvedValue(2);
    const detail = await service.findOne('tid');
    expect(detail.hasCreatedOpPlans).toBe(true);
  });
});
