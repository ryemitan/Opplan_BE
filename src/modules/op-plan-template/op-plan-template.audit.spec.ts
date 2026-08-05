import { OpPlanTemplateService } from './op-plan-template.service';
import { EOpPlanTemplateStatus } from './enums/op-plan-template-status.enum';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { EAuditEntity } from '../audit-log/enums/audit-entity.enum';
import { EAuditAction } from '../audit-log/enums/audit-action.enum';

/**
 * Audit-logging wiring for the OP Plan Template module (AOP-6692, Phase 1).
 * Each write op emits a fire-and-forget audit log via a mocked AuditLogService;
 * the actor context is stubbed to a resolved value so the `if (actorCtx)` guard
 * passes. Template logs must carry NO org-scoped metadata (Platform-Admin-only
 * visibility). The Update event's classified changes are Phase 2.
 */
describe('OpPlanTemplateService — audit logging (AOP-6692)', () => {
  let repo: any;
  let redis: any;
  let auditLog: any;
  let auditActor: any;
  let service: OpPlanTemplateService;

  const user = {
    id: 7,
    firstName: 'Ihor',
    lastName: 'S',
    email: 'ihor@x.io',
  } as any;
  const actor = { id: 7, firstName: 'Ihor', lastName: 'S', email: 'ihor@x.io' };
  const actorRoles = ['PLATFORM_ADMINISTRATOR'];

  beforeEach(() => {
    repo = {
      existsByName: jest.fn().mockResolvedValue(false),
      existsByNameExcludingId: jest.fn().mockResolvedValue(false),
      create: jest.fn(),
      findById: jest.fn(),
      updateById: jest.fn(),
      deleteById: jest.fn().mockResolvedValue(undefined),
      existsPublishedByYear: jest.fn().mockResolvedValue(false),
      findPublishedYears: jest.fn().mockResolvedValue([]),
    };
    redis = {
      getTemplateEditLock: jest.fn().mockResolvedValue(null),
      setTemplateEditLock: jest.fn().mockResolvedValue(undefined),
      deleteTemplateEditLock: jest.fn().mockResolvedValue(undefined),
    };
    auditLog = {
      logCreate: jest.fn(),
      logAction: jest.fn(),
      logDelete: jest.fn(),
      logUpdate: jest.fn(),
    };
    auditActor = {
      forUser: jest.fn().mockResolvedValue({ actor, actorRoles }),
    };
    service = new OpPlanTemplateService(
      repo,
      redis,
      auditLog,
      auditActor,
      {} as never,
    );
  });

  it('logs Template Created with name snapshot', async () => {
    repo.create.mockResolvedValue({
      _id: 'tid-create',
      name: 'My Template',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
    });

    await service.create({ name: 'My Template' } as any, user);

    expect(auditLog.logCreate).toHaveBeenCalledTimes(1);
    expect(auditLog.logCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: 'tid-create',
        entityName: 'My Template',
        actor,
        actorRoles,
        snapshot: { templateName: 'My Template' },
      }),
    );
  });

  it('logs Template Duplicated with source and created names', async () => {
    repo.findById.mockResolvedValue({
      name: 'Source Template',
      status: EOpPlanTemplateStatus.PUBLISHED,
      toObject: () => ({
        _id: 'src',
        name: 'Source Template',
        status: EOpPlanTemplateStatus.PUBLISHED,
        sections: [],
      }),
    });
    repo.create.mockResolvedValue({
      _id: 'tid-dup',
      name: 'Copy Template',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
    });

    await service.duplicate('src', { name: 'Copy Template' } as any, user);

    expect(auditLog.logAction).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: 'tid-dup',
        entityName: 'Copy Template',
        actionType: EAuditAction.DUPLICATE,
        snapshot: {
          sourceTemplateName: 'Source Template',
          status: EOpPlanTemplateStatus.PUBLISHED,
          createdTemplateName: 'Copy Template',
        },
      }),
    );
  });

  it('logs Template Published', async () => {
    const year = Math.max(new Date().getFullYear(), 2027) + 1;
    const doc = {
      _id: 'tid-pub',
      name: 'Publish Me',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      opPlanTitleFormat: [{ kind: 'text', value: 'OP Plan' }],
      sections: [
        {
          uid: 's1',
          titleFormat: [],
          order: 1,
          items: [
            { uid: 'ope', type: ETemplateItemType.OP_PLAN_ELEMENTS, order: 1 },
            {
              uid: 'bud',
              type: ETemplateItemType.BUDGET,
              order: 2,
              categories: [
                {
                  uid: 'c',
                  kind: 'revenue',
                  label: 'R',
                  order: 0,
                  fields: [{ uid: 'f', label: 'F', order: 0 }],
                  groups: [],
                },
              ],
            },
            {
              uid: 'kp',
              type: ETemplateItemType.KEY_PROCESSES,
              order: 3,
              columns: [{ uid: 'k', label: 'K', mandatory: true }],
            },
            {
              uid: 'mp',
              type: ETemplateItemType.MANPOWER_TABLE,
              order: 4,
              columns: [{ uid: 'm', label: 'M', mandatory: true }],
            },
            {
              uid: 'wp',
              type: ETemplateItemType.WORK_PROGRAMMES,
              order: 5,
              // AOP-6181: a publishable Work Programmes element needs ≥1 pillar.
              pillars: [
                {
                  uid: 'p1',
                  order: 1,
                  name: 'Pillar 1',
                  tables: [
                    {
                      uid: 't1',
                      order: 1,
                      required: false,
                      label: [{ kind: 'text', value: 'Strategic' }],
                      columns: [{ uid: 'c1', label: 'Initiative' }],
                    },
                  ],
                  assignedEntities: [],
                },
              ],
            },
          ],
        },
      ],
    };
    repo.findById.mockResolvedValue(doc);
    repo.updateById.mockResolvedValue({
      ...doc,
      status: EOpPlanTemplateStatus.PUBLISHED,
      year,
    });

    await service.publish('tid-pub', { year } as any, user);

    expect(auditLog.logAction).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: 'tid-pub',
        entityName: 'Publish Me',
        actionType: EAuditAction.PUBLISH,
        snapshot: { templateName: 'Publish Me' },
      }),
    );
  });

  it('logs Template Deleted', async () => {
    repo.findById.mockResolvedValue({
      _id: 'tid-del',
      name: 'Delete Me',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
    });

    await service.delete('tid-del', user);

    expect(auditLog.logDelete).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: EAuditEntity.OP_PLAN_TEMPLATE,
        entityId: 'tid-del',
        entityName: 'Delete Me',
        snapshot: { templateName: 'Delete Me' },
      }),
    );
  });

  it('omits org-scoped metadata so only Platform Admin sees them', async () => {
    repo.create.mockResolvedValue({
      _id: 'tid-meta',
      name: 'Scopeless',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
    });

    await service.create({ name: 'Scopeless' } as any, user);

    const payload = auditLog.logCreate.mock.calls[0][0];
    // Templates are not org-scoped: no divisionId/departmentId/subsidiaryId,
    // which is exactly what keeps the log invisible to non-Platform admins.
    expect(payload.metadata).toBeUndefined();
  });

  it('logs Template Updated with classified changes', async () => {
    repo.findById.mockResolvedValue({
      _id: 'tid-upd',
      name: 'Before Name',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      opPlanTitleFormat: [{ kind: 'text', value: 'Old' }],
      sections: [],
    });
    repo.updateById.mockResolvedValue({
      _id: 'tid-upd',
      name: 'After Name',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      opPlanTitleFormat: [{ kind: 'text', value: 'New' }],
      sections: [
        {
          uid: 's1',
          titleFormat: [{ kind: 'text', value: 'Sec' }],
          order: 1,
          items: [],
        },
      ],
    });

    await service.update(
      'tid-upd',
      {
        name: 'After Name',
        opPlanTitleFormat: [{ kind: 'text', value: 'New' }],
        sections: [
          {
            uid: 's1',
            titleFormat: [{ kind: 'text', value: 'Sec' }],
            order: 1,
            items: [],
          },
        ],
      } as any,
      user,
    );

    expect(auditLog.logUpdate).toHaveBeenCalledTimes(1);
    const payload = auditLog.logUpdate.mock.calls[0][0];
    expect(payload).toMatchObject({
      entityType: EAuditEntity.OP_PLAN_TEMPLATE,
      entityId: 'tid-upd',
      entityName: 'After Name',
      snapshot: { templateName: 'After Name' },
    });
    const keys = payload.changes.map(
      (c: { field: string; changeType?: string }) =>
        `${c.field} — ${c.changeType}`,
    );
    expect(keys).toContain('Template Name — Update');
    expect(keys).toContain('OP Plan Name Format — Update');
    expect(keys).toContain('Section: Sec — Add');
  });
});
