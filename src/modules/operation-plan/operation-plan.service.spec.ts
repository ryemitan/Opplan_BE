import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanService } from './operation-plan.service';
import { ENTITY_CONVERSION_ERROR_VOCABULARY } from '../../common/error-vocabularies/entity-conversion.error.vocabulary';
import { ERole } from '../user-role/enums/role.enum';
import { EOperationPlanStatus } from './enums/operation-plan-status.enum';
import { EOperationPlanEntityType } from '../../common/enums/operation-plan.enum';
import { EArchiveReason } from './enums/archive-reason.enum';
import { EPermissionAction } from '../../common/enums/permission-action.enum';
import { User } from '../../common/database/models/user.model';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '../../common/error-vocabularies/operation-plan.error.vocabulary';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '../../common/error-vocabularies/op-plan-template.error.vocabulary';
import { EOpPlanTemplateStatus } from '../op-plan-template/enums/op-plan-template-status.enum';
import { ETemplateTitleToken } from '../op-plan-template/enums/template-title-token.enum';
import { EUserAssignment } from '../user/enums/user-assignment.enum';
import { EPdfType } from '../pdf/enums/pdf-type.enum';

/**
 * Slim unit tests for `createOpPlanFromCopy` (template-aware copy, AOP-6775).
 *
 * The service has 50+ constructor deps; the copy path touches only a handful.
 * We instantiate via `Object.create(prototype)` (so pure helpers like
 * `resolveEntityTypeLabel` / `actualizeManpowerRows` run for real) and attach
 * the mocks the method actually calls, avoiding a 50-provider TestingModule.
 *
 * Scope split (per .claude/rules/testing.md): this unit spec pins the copy
 * path's domain-error vocabulary, the entity-scope permission call and the
 * create-parity side effects. The HTTP envelope + full mapping behaviour live
 * in `test/operation-plan/operation-plan-from-copy.e2e-spec.ts`.
 */
describe('OperationPlanService.createOpPlanFromCopy', () => {
  const TARGET_YEAR = new Date().getFullYear() + 1;

  const twelveWorkProgrammes = () =>
    Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      name: `Programme ${index + 1}`,
    }));

  const publishedTemplate = () => ({
    id: 'target-template-id',
    status: EOpPlanTemplateStatus.PUBLISHED,
    year: TARGET_YEAR,
    opPlanTitleFormat: [{ kind: 'text', value: 'Target Plan Title' }],
    sections: [],
  });

  const buildSource = (overrides: Record<string, unknown> = {}) => {
    const base = {
      _id: 'sourceId',
      entityType: EOperationPlanEntityType.SUBSIDIARY,
      entityId: 1,
      templateId: null,
      isArchived: true,
      archivedAt: new Date('2025-01-01'),
      archivedByUserId: 99,
      archiveReason: EArchiveReason.MANUAL,
      exemptFromAutoArchive: true,
      status: EOperationPlanStatus.CLEARED,
      year: TARGET_YEAR - 2,
      title: 'Original Title',
      sections: {},
      copies: ['copyOne', 'copyTwo'],
      publishedAt: new Date('2025-06-01'),
      ...overrides,
    };
    return { ...base, toObject: () => ({ ...base }) };
  };

  const buildService = (opts: {
    source?: ReturnType<typeof buildSource>;
    template?: unknown;
    canHasAnOpPlan?: boolean;
  }) => {
    const source = opts.source ?? buildSource();
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    const createMock = jest
      .fn()
      .mockResolvedValue({ _id: 'newId', title: 'Target Plan Title' });
    const changeHasOpFlagMock = jest.fn().mockResolvedValue(undefined);
    const updateDashboardMock = jest.fn().mockResolvedValue(undefined);
    const logCreateMock = jest.fn();
    const checkOPermissionsMock = jest.fn().mockResolvedValue(undefined);

    (service as any).operationPlanRepository = {
      create: createMock,
      getOPYearsByEntity: jest.fn().mockResolvedValue([]),
    };
    // AOP-4875: the year guard now spans the conversion chain, so create()
    // resolves conversion links via these services.
    (service as any).departmentService = {
      findArchivedConversionLinks: jest.fn().mockResolvedValue([]),
    };
    (service as any).divisionService = {
      findArchivedConversionLinks: jest.fn().mockResolvedValue([]),
    };
    (service as any).opPlanTemplateRepository = {
      findPublishedByYear: jest
        .fn()
        .mockResolvedValue(
          'template' in opts ? opts.template : publishedTemplate(),
        ),
      findById: jest.fn().mockResolvedValue(null),
    };
    (service as any).workProgramService = {
      findMany: jest.fn().mockResolvedValue(twelveWorkProgrammes()),
    };
    (service as any).getOPById = jest
      .fn()
      .mockResolvedValueOnce(source)
      .mockResolvedValueOnce({ _id: 'newId', title: 'Target Plan Title' });
    (service as any).getAllowedOpYears = jest
      .fn()
      .mockReturnValue([TARGET_YEAR]);
    (service as any).getOpPlanEntity = jest.fn().mockResolvedValue({
      canHasAnOpPlan: opts.canHasAnOpPlan ?? true,
      fullName: 'Test Entity',
      shortName: 'TEST',
    });
    (service as any).checkOPermissions = checkOPermissionsMock;
    (service as any).changeHasOpFlag = changeHasOpFlagMock;
    (service as any).updateDashBoardData = updateDashboardMock;
    (service as any).opAuditMetadata = jest.fn().mockReturnValue({});
    (service as any).auditActorContext = {
      forUser: jest
        .fn()
        .mockResolvedValue({ actor: { id: 1 }, actorRoles: [] }),
    };
    (service as any).auditLogService = { logCreate: logCreateMock };

    return {
      service,
      createMock,
      changeHasOpFlagMock,
      updateDashboardMock,
      logCreateMock,
      checkOPermissionsMock,
    };
  };

  const user = { id: 1 } as User;

  it('creates a fresh DRAFT from the target template, carrying no archive/copies/publish state from the source (Bug 3)', async () => {
    // Bug 3 (archive-regression) can no longer recur: the copy is built from
    // the target template, not by spreading the source document, so archive
    // and publish state simply never transfer.
    const { service, createMock } = buildService({
      source: buildSource({ isArchived: true }),
    });

    await service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user);

    expect(createMock).toHaveBeenCalledTimes(1);
    const created = createMock.mock.calls[0][0];
    expect(created.status).toBe(EOperationPlanStatus.DRAFT);
    expect(created.year).toBe(TARGET_YEAR);
    expect(created.createdByUser).toBe(user.id);
    expect(created.templateId).toBe('target-template-id');
    expect(created.legacyOpPlan).toBe(false);
    expect(created.title).toBe('Target Plan Title');
    // No source archive/copies/publish state leaks onto the new document.
    expect(created.isArchived).toBeUndefined();
    expect(created.archivedAt).toBeUndefined();
    expect(created.copies).toBeUndefined();
    expect(created.publishedAt).toBeUndefined();
    expect(created._id).toBeUndefined();
  });

  it('createOpPlanFromCopy throws NO_PUBLISHED_TEMPLATE_FOR_YEAR when the target year has no published template', async () => {
    const { service } = buildService({ template: null });

    await expect(
      service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user),
    ).rejects.toThrow(
      new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.NO_PUBLISHED_TEMPLATE_FOR_YEAR,
      ),
    );
  });

  it('throws OPERATION_PLAN_CAN_NOT_BE_CREATED when the entity cannot hold an OP plan', async () => {
    const { service } = buildService({ canHasAnOpPlan: false });

    await expect(
      service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user),
    ).rejects.toThrow(
      new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_CAN_NOT_BE_CREATED,
      ),
    );
  });

  it('enforces the entity-scope permission with CREATE_OP_PLAN and the target year', async () => {
    const { service, checkOPermissionsMock } = buildService({});

    await service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user);

    expect(checkOPermissionsMock).toHaveBeenCalledWith(
      user,
      1,
      EOperationPlanEntityType.SUBSIDIARY,
      EPermissionAction.CREATE_OP_PLAN,
      TARGET_YEAR,
    );
  });

  it('createOpPlanFromCopy runs create-parity side effects', async () => {
    const { service, changeHasOpFlagMock, updateDashboardMock, logCreateMock } =
      buildService({});

    await service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user);

    expect(changeHasOpFlagMock).toHaveBeenCalledWith(
      EOperationPlanEntityType.SUBSIDIARY,
      1,
      true,
    );
    expect(updateDashboardMock).toHaveBeenCalledTimes(1);
    expect(logCreateMock).toHaveBeenCalledTimes(1);
  });

  it('returns the new plan with the canonical `id` so callers can open it (AOP-6962)', async () => {
    // `getOPById` reads through `.lean()`, so the document carries only `_id`.
    // Callers navigate to the new plan by `id` — the field create() and the list
    // endpoint expose; returning the bare lean doc left them with nothing.
    const { service } = buildService({});

    const created = await service.createOpPlanFromCopy(
      'sourceId',
      TARGET_YEAR,
      user,
    );

    expect(created.id).toBe('newId');
  });
});

describe('OperationPlanService.actualizeManpowerRows', () => {
  const buildService = (opts: {
    liveUnitIds: number[];
    liveJobTitleIds: number[];
  }) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    (service as any).isUnitPresent = jest
      .fn()
      .mockImplementation((unitId: number) =>
        Promise.resolve(opts.liveUnitIds.includes(unitId)),
      );
    (service as any).isJobTitlePresent = jest
      .fn()
      .mockImplementation((jobTitleId: number) =>
        Promise.resolve(opts.liveJobTitleIds.includes(jobTitleId)),
      );
    return service;
  };

  const row = (
    unitId: number,
    currentJobTitleIds: number[],
    requiredJobTitleIds: number[],
  ) => ({
    unit: { id: unitId },
    currentStaff: currentJobTitleIds.map((id) => ({ jobTitle: { id } })),
    requiredStaff: requiredJobTitleIds.map((id) => ({ jobTitle: { id } })),
  });

  const actualize = (service: OperationPlanService, rows: unknown[]) =>
    (service as any).actualizeManpowerRows(rows) as Promise<any[]>;

  it('drops an entire row whose unit no longer exists', async () => {
    const service = buildService({ liveUnitIds: [1], liveJobTitleIds: [10] });

    const result = await actualize(service, [
      row(1, [10], []),
      row(2, [10], []), // unit 2 gone → whole row dropped
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].unit.id).toBe(1);
  });

  it('drops staff whose job title no longer exists but keeps the row', async () => {
    const service = buildService({ liveUnitIds: [1], liveJobTitleIds: [10] });

    const result = await actualize(service, [row(1, [10, 99], [99])]);

    expect(result).toHaveLength(1);
    expect(result[0].currentStaff.map((s: any) => s.jobTitle.id)).toEqual([10]);
    expect(result[0].requiredStaff).toEqual([]);
  });

  it('drops a row left with no staff after job-title filtering', async () => {
    const service = buildService({ liveUnitIds: [1], liveJobTitleIds: [] });

    const result = await actualize(service, [row(1, [99], [98])]);

    expect(result).toEqual([]);
  });

  it('returns an empty array for empty input', async () => {
    const service = buildService({ liveUnitIds: [], liveJobTitleIds: [] });

    expect(await actualize(service, [])).toEqual([]);
  });
});

describe('OperationPlanService.create — template resolution', () => {
  const YEAR = new Date().getFullYear() + 1;

  const buildService = (publishedTemplate: unknown) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    (service as any).getOpPlanEntity = jest.fn().mockResolvedValue({
      canHasAnOpPlan: true,
      fullName: 'Treasury and Markets',
      shortName: 'TRME',
    });
    (service as any).getAllowedOpYears = jest.fn().mockReturnValue([YEAR]);
    (service as any).checkOPermissions = jest.fn().mockResolvedValue(undefined);
    (service as any).operationPlanRepository = {
      getOPYearsByEntity: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ _id: 'newId' }),
    };
    (service as any).opPlanTemplateRepository = {
      findPublishedByYear: jest.fn().mockResolvedValue(publishedTemplate),
    };
    // AOP-4875: the year guard now spans the conversion chain.
    (service as any).departmentService = {
      findArchivedConversionLinks: jest.fn().mockResolvedValue([]),
    };
    (service as any).divisionService = {
      findArchivedConversionLinks: jest.fn().mockResolvedValue([]),
    };
    return service;
  };

  it('throws NO_PUBLISHED_TEMPLATE_FOR_YEAR when no published template exists', async () => {
    const service = buildService(null);
    const user = { id: 1 } as User;

    await expect(
      service.create(
        {
          entityType: EOperationPlanEntityType.DEPARTMENT,
          entityId: 1,
          year: YEAR,
        },
        user,
      ),
    ).rejects.toThrow(
      new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.NO_PUBLISHED_TEMPLATE_FOR_YEAR,
      ),
    );
  });
});

describe('OperationPlanService.previewTemplate', () => {
  const YEAR = new Date().getFullYear() + 1;

  const buildService = (template: unknown) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    const createMock = jest.fn();
    (service as any).opPlanTemplateRepository = {
      findById: jest.fn().mockResolvedValue(template),
    };
    (service as any).getOpPlanEntity = jest.fn().mockResolvedValue({
      fullName: 'Treasury and Markets',
      shortName: 'TRME',
    });
    (service as any).workProgramService = {
      findMany: jest.fn().mockResolvedValue([]),
    };
    // Attached only to prove the read-only invariant (never called).
    (service as any).operationPlanRepository = { create: createMock };
    return { service, createMock };
  };

  it('previewTemplate materializes without persisting', async () => {
    const { service, createMock } = buildService({
      name: 'Trade Finance FY',
      status: EOpPlanTemplateStatus.PUBLISHED,
      year: YEAR,
      opPlanTitleFormat: [{ kind: 'text', value: 'OP Plan' }],
      sections: [],
    });

    const result = await service.previewTemplate(
      'templateId',
      EOperationPlanEntityType.DEPARTMENT,
      1,
    );

    expect(result.title).toBe('OP Plan');
    expect(result.sections).toEqual({});
    expect(result.template).toEqual({
      name: 'Trade Finance FY',
      status: EOpPlanTemplateStatus.PUBLISHED,
      year: YEAR,
    });
    // read-only: the preview never writes an OP Plan
    expect(createMock).not.toHaveBeenCalled();
  });

  it('previewTemplate throws TEMPLATE_NOT_FOUND for a missing template', async () => {
    const { service } = buildService(null);

    await expect(
      service.previewTemplate(
        'missing',
        EOperationPlanEntityType.DEPARTMENT,
        1,
      ),
    ).rejects.toThrow(
      new NotFoundException(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TEMPLATE_NOT_FOUND,
      ),
    );
  });

  it('previewTemplate samples next year for an unpublished template', async () => {
    // AOP-6995: the sample used to be the current year, which read as stale for
    // a template being drafted during one cycle for the next one. The rule
    // itself is pinned in `template-preview-year.util.spec.ts`; this asserts the
    // preview resolves its title tokens against it.
    const nextYear = new Date().getFullYear() + 1;
    const { service } = buildService({
      name: 'Draft T',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
      // A CURRENT_YEAR token so the resolved title reflects the sampled year.
      opPlanTitleFormat: [
        { kind: 'token', token: ETemplateTitleToken.CURRENT_YEAR },
      ],
      sections: [],
    });

    const result = await service.previewTemplate(
      'templateId',
      EOperationPlanEntityType.DEPARTMENT,
      1,
    );

    expect(result.title).toBe(String(nextYear));
    expect(result.template.year).toBeNull();
    expect(result.template.status).toBe(EOpPlanTemplateStatus.UNPUBLISHED);
  });
});

/**
 * editStart must capture an immutable fork-time base snapshot on the copy
 * (`baseSections`) — the common ancestor 3-way conflict detection needs
 * (AOP-3677). Same slim `Object.create(prototype)` + hand-mocked-deps pattern
 * as the blocks above.
 */
describe('OperationPlanService.editStart — base snapshot', () => {
  // A valid ObjectId string: editStart wraps `id` in `new Types.ObjectId(id)`.
  const MAIN_ID = '64a99f2e4f3b2c1a8e7d6f5a';
  const user = { id: 7 } as User;

  const buildService = () => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    const mainSections = {
      section1: { title: 'Overview', content: [] },
      section2: { title: 'Work Programmes', entities: [] },
    };
    const mainPlan = {
      _id: MAIN_ID,
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: 3,
      year: new Date().getFullYear(),
      title: 'Dept Plan',
      status: EOperationPlanStatus.DRAFT,
      sections: mainSections,
      templateId: null,
      legacyOpPlan: true,
    };
    const newCopy = { _id: 'copyId', ...mainPlan };

    const createMock = jest.fn().mockResolvedValue(newCopy);

    (service as any).logger = { log: jest.fn() };
    (service as any).assertMainNotArchivedById = jest
      .fn()
      .mockResolvedValue(undefined);
    (service as any).getOPCopyByOPIdForEdit = jest
      .fn()
      .mockResolvedValueOnce(null) // no existing copy → create path
      .mockResolvedValueOnce(newCopy); // re-read after create
    (service as any).getOPById = jest.fn().mockResolvedValue(mainPlan);
    (service as any).operationPlanCopyRepository = { create: createMock };
    (service as any).operationPlanEventService = {
      addUserToEditList: jest.fn().mockResolvedValue(undefined),
    };
    (service as any).operationPlanRepository = {
      pushCopyIdToOPCopies: jest.fn().mockResolvedValue(undefined),
    };
    (service as any).getOpPlanEntity = jest
      .fn()
      .mockResolvedValue({ fullName: 'Dept', shortName: 'D' });
    (service as any).fileService = {
      processObjectAndDownloadImages: jest
        .fn()
        .mockResolvedValue({ updatedOpPlan: newCopy }),
    };

    return { service, createMock, mainSections };
  };

  it('editStart stores baseSections snapshot from the main plan', async () => {
    const { service, createMock, mainSections } = buildService();

    await service.editStart(MAIN_ID, user);

    expect(createMock).toHaveBeenCalledTimes(1);
    const payload = createMock.mock.calls[0][0];
    // Base snapshot equals the source plan's sections at fork...
    expect(payload.baseSections).toEqual(mainSections);
    // ...captured from the same source the working `sections` came from.
    expect(payload.baseSections).toBe(payload.sections);
  });
});

/**
 * getChanges must keep working for copies forked before `baseSections` shipped:
 * with no base snapshot it falls back to the legacy 2-way whole-document diff
 * (AOP-3677). The date/resolution preamble runs for real via the prototype.
 */
describe('OperationPlanService.getChanges — legacy fallback', () => {
  const user = { id: 5 } as User;

  it('getChanges falls back to 2-way diff for a legacy copy without baseSections', async () => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    // No `baseSections` → legacy copy. Forked before main's last publish so the
    // date preamble does not short-circuit; not resolved so nothing suppresses.
    const copy = {
      mainOpPlanId: 'mainId',
      createdAt: new Date('2026-01-01'),
      isConflictsResolved: false,
      sections: { s1: { title: 'B' } },
    };
    const main = {
      publishedAt: new Date('2026-06-01'),
      updatedAt: new Date('2026-06-01'),
      sections: { s1: { title: 'A' } },
    };

    (service as any).getOpCopyById = jest.fn().mockResolvedValue(copy);
    (service as any).getOPById = jest.fn().mockResolvedValue(main);

    const result = await service.getChanges('copyId', user);

    // Legacy whole-document 2-way diff still surfaces the section difference.
    expect(result).toEqual([
      { path: 'sections.s1.title', valueInMain: 'A', valueInCopy: 'B' },
    ]);
  });

  it('falls back to 2-way diff when baseSections is present but empty', async () => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    // An empty base is not a trustworthy 3-way ancestor → 2-way fallback.
    const copy = {
      mainOpPlanId: 'mainId',
      createdAt: new Date('2026-01-01'),
      isConflictsResolved: false,
      baseSections: {},
      sections: { s1: { title: 'B' } },
    };
    const main = {
      publishedAt: new Date('2026-06-01'),
      updatedAt: new Date('2026-06-01'),
      sections: { s1: { title: 'A' } },
    };

    (service as any).getOpCopyById = jest.fn().mockResolvedValue(copy);
    (service as any).getOPById = jest.fn().mockResolvedValue(main);

    const result = await service.getChanges('copyId', user);

    expect(result).toEqual([
      { path: 'sections.s1.title', valueInMain: 'A', valueInCopy: 'B' },
    ]);
  });
});

/**
 * With a populated `baseSections`, getChanges routes through the 3-way
 * section-keyed detector — NOT the legacy 2-way whole-document diff (AOP-3677).
 * These lock the route: a 2-way diff would report every divergence, so the
 * different-section case returning [] is what proves the 3-way path is live.
 */
describe('OperationPlanService.getChanges — 3-way routing', () => {
  const user = { id: 5 } as User;

  const buildService = (
    baseSections: Record<string, unknown>,
    mineSections: Record<string, unknown>,
    theirsSections: Record<string, unknown>,
  ) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    const copy = {
      mainOpPlanId: 'mainId',
      createdAt: new Date('2026-01-01'),
      isConflictsResolved: false,
      baseSections,
      sections: mineSections,
    };
    const main = {
      publishedAt: new Date('2026-06-01'),
      updatedAt: new Date('2026-06-01'),
      sections: theirsSections,
    };

    (service as any).getOpCopyById = jest.fn().mockResolvedValue(copy);
    (service as any).getOPById = jest.fn().mockResolvedValue(main);
    return service;
  };

  it('returns no conflict when each side changed a different section', async () => {
    const service = buildService(
      { s1: { title: 'A' }, s2: { title: 'B' } }, // base
      { s1: { title: 'A' }, s2: { title: 'B — mine' } }, // mine
      { s1: { title: 'A — published' }, s2: { title: 'B' } }, // theirs
    );

    // 2-way would report BOTH s1 and s2; the 3-way route reports neither.
    await expect(service.getChanges('copyId', user)).resolves.toEqual([]);
  });

  it('returns a conflict when both sides changed the same section', async () => {
    const service = buildService(
      { s1: { title: 'A' } },
      { s1: { title: 'A — mine' } },
      { s1: { title: 'A — theirs' } },
    );

    await expect(service.getChanges('copyId', user)).resolves.toEqual([
      {
        path: 'sections.s1.title',
        valueInMain: 'A — theirs',
        valueInCopy: 'A — mine',
      },
    ]);
  });
});

/**
 * "Update from published version" (resolve) must fast-forward sections only the
 * published main changed into the copy — because the FE's conflict list is now
 * narrowed to genuine conflicts, non-conflicting updates aren't sent back and
 * would otherwise be lost until a full reload (AOP-3677). A plain autosave
 * (isConflictsResolved=false) must NOT pull the other user's changes.
 */
describe('OperationPlanService.updateOpPlan — merge-on-resolve', () => {
  const user = { id: 9 } as User;

  const buildService = () => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    // Copy (User B): forked with base = original; B changed k2 only, k1 stale.
    const copy = {
      mainOpPlanId: 'mainId',
      createdAt: new Date('2026-01-01'),
      baseSections: { k1: { title: 'orig' }, k2: { title: 'orig' } },
    };
    // Published main (User A changed k1).
    const main = {
      sections: { k1: { title: 'main k1' }, k2: { title: 'orig' } },
    };

    let capturedSections: Record<string, { title?: string }> | undefined;

    (service as any).sequelize = {
      transaction: jest
        .fn()
        .mockResolvedValue({ commit: jest.fn(), rollback: jest.fn() }),
    };
    (service as any).findOne = jest.fn().mockResolvedValue(copy);
    (service as any).assertMainNotArchivedById = jest
      .fn()
      .mockResolvedValue(undefined);
    (service as any).checkOPermissions = jest.fn().mockResolvedValue(undefined);
    (service as any).getOPById = jest.fn().mockResolvedValue(main);
    // Isolate the merge gate: no-op the content cleaner (uid stamping).
    (service as any).cleanNullValuesFromContent = jest.fn();
    (service as any).fileService = {
      processObjectAndUploadImages: jest
        .fn()
        .mockImplementation((d: unknown) => ({
          updatedOpPlan: d,
          newImageUrls: [],
        })),
      processObjectAndDownloadImages: jest
        .fn()
        .mockImplementation((d: unknown) => ({ updatedOpPlan: d })),
    };
    (service as any).removeUnusedOpPlanImages = jest
      .fn()
      .mockResolvedValue(undefined);
    (service as any).operationPlanImageRepository = {
      insertMany: jest.fn().mockResolvedValue(undefined),
    };
    (service as any).updateOpAndRelatedEntity = jest
      .fn()
      .mockImplementation((_id: string, plan: { sections: never }) => {
        capturedSections = plan.sections;
        return plan;
      });
    (service as any).operationPlanCopyRepository = {
      update: jest.fn().mockResolvedValue(undefined),
    };
    (service as any).auditActorContext = {
      forUser: jest.fn().mockResolvedValue(null), // skip audit block
    };

    const data = {
      entityType: EOperationPlanEntityType.DEPARTMENT,
      entityId: 1,
      sections: { k1: { title: 'orig' }, k2: { title: 'B' } },
    } as unknown as Parameters<OperationPlanService['updateOpPlan']>[1];

    return { service, data, get: () => capturedSections };
  };

  it('fast-forwards a published-only section into the copy on resolve', async () => {
    const { service, data, get } = buildService();

    await service.updateOpPlan('copyId', data, user, true);

    const sections = get()!;
    // k1 (changed only by the other user) fast-forwarded; k2 (mine) kept.
    expect(sections.k1.title).toBe('main k1');
    expect(sections.k2.title).toBe('B');
  });

  it('does not pull the published section on a plain autosave', async () => {
    const { service, data, get } = buildService();

    await service.updateOpPlan('copyId', data, user, false);

    const sections = get()!;
    // No merge: the copy keeps its own stale k1.
    expect(sections.k1.title).toBe('orig');
    expect(sections.k2.title).toBe('B');
  });
});

/**
 * Regression coverage for the CREATE_OP_PLAN department→division fallback.
 *
 * When a HoD's department cannot hold its own OP plan, `standardUserCreateOPLogic`
 * falls back to the parent division and must offer it only if the DIVISION has
 * free years. A bug computed the division's free years using the *department's*
 * id (with entityType=Division), which never matches an existing plan → the
 * division looked "empty" and was always offered, even when every one of its
 * years was already taken (dev: HoD of dept 696 → division 344 offered despite
 * 344 having no free years, which then dead-ended the "available years" call).
 */
describe('OperationPlanService.standardUserCreateOPLogic department fallback', () => {
  const buildService = (opts: {
    department: {
      hasAnOpPlan: boolean;
      divisionId: number;
      canHasAnOpPlan: boolean;
    };
    division: { hasAnOpPlan: boolean; canHasAnOpPlan: boolean };
    deptYears: number[];
    divYearsById: Record<number, number[]>;
  }) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    (service as any).departmentService = {
      getHasAnOpPlanColumnValue: jest.fn().mockResolvedValue(opts.department),
    };
    (service as any).divisionService = {
      getHasAnOpPlanColumnValue: jest.fn().mockResolvedValue(opts.division),
    };
    (service as any).subsidiaryService = {
      getHasAnOpPlanColumnValue: jest.fn(),
    };

    const allowedYearsSpy = jest
      .fn()
      .mockImplementation((params: any, query: any) =>
        query.entityType === EOperationPlanEntityType.DEPARTMENT
          ? opts.deptYears
          : opts.divYearsById[params.entityId] ?? [],
      );
    (service as any).getAllowedOpYearsByEntityIdAndType = allowedYearsSpy;

    return { service, allowedYearsSpy };
  };

  const hodRole = () =>
    ({
      roleAssignments: [
        { entityType: EUserAssignment.DEPARTMENT, entityId: 696 },
      ],
    }) as any;

  it('checks the parent division years by the DIVISION id, never the department id', async () => {
    const { service, allowedYearsSpy } = buildService({
      department: {
        hasAnOpPlan: false,
        divisionId: 344,
        canHasAnOpPlan: false,
      },
      division: { hasAnOpPlan: true, canHasAnOpPlan: true },
      deptYears: [2024, 2025, 2026, 2027],
      divYearsById: { 344: [] }, // division 344: every year already taken
    });

    const result = await (service as any).standardUserCreateOPLogic(
      hodRole(),
      undefined,
    );

    expect(allowedYearsSpy).toHaveBeenCalledWith(
      { entityId: 344 },
      { entityType: EOperationPlanEntityType.DIVISION },
    );
    expect(allowedYearsSpy).not.toHaveBeenCalledWith(
      { entityId: 696 },
      { entityType: EOperationPlanEntityType.DIVISION },
    );
    // 344 has no free years → it must NOT be offered for creation.
    expect(result.canManipulateDiv).toEqual([]);
    expect(result.canManipulateDep).toEqual([]);
  });

  it('offers the parent division only when the division itself has free years', async () => {
    const { service } = buildService({
      department: {
        hasAnOpPlan: false,
        divisionId: 344,
        canHasAnOpPlan: false,
      },
      division: { hasAnOpPlan: true, canHasAnOpPlan: true },
      deptYears: [2024],
      divYearsById: { 344: [2025] }, // division 344 has a free year
    });

    const result = await (service as any).standardUserCreateOPLogic(
      hodRole(),
      undefined,
    );

    expect(result.canManipulateDiv).toEqual([344]);
  });
});

/**
 * AOP-4875 §2.6 — conversion-link permission expansion, view-only assertion
 * and the year-guard spanning the conversion chain. Built via
 * Object.create(prototype) so only the handful of deps each path touches are
 * stubbed (the service has 50+ constructor deps).
 */
describe('OperationPlanService — historical OP visibility (AOP-4875)', () => {
  describe('getUserOPUpdatePermissions — conversion-link expansion', () => {
    it('adds the archived predecessor department when the user has the successor division', async () => {
      const service = Object.create(
        OperationPlanService.prototype,
      ) as OperationPlanService;
      // MD role resolves to division 20 (the live successor).
      (service as any).roleGroupTwoPermissions = jest.fn().mockResolvedValue({
        departmentIds: [],
        divisionIds: [20],
        subsidiaryIds: [],
      });
      // Archived dept 10 was converted into division 20.
      (service as any).departmentService = {
        findArchivedConversionLinks: jest
          .fn()
          .mockResolvedValue([{ id: 10, convertedToDivisionId: 20 }]),
      };
      (service as any).divisionService = {
        findArchivedConversionLinks: jest.fn().mockResolvedValue([]),
      };

      const user = {
        roles: [{ role: ERole.MANAGING_DIRECTOR, roleAssignments: [] }],
      } as unknown as User;

      const result = (await service.getUserOPUpdatePermissions(user)) as {
        departmentIds: number[];
        divisionIds: number[];
      };

      expect(result.divisionIds).toContain(20);
      // The archived predecessor is pulled in via the conversion link.
      expect(result.departmentIds).toContain(10);
    });
  });

  describe('checkOPermissions — archived entities are view-only', () => {
    const build = () => {
      const service = Object.create(
        OperationPlanService.prototype,
      ) as OperationPlanService;
      // Entity 5 resolves in scope (added by the expansion).
      (service as any).getUserOPPermissions = jest.fn().mockResolvedValue({
        departmentIds: [5],
        divisionIds: [],
        subsidiaryIds: [],
      });
      // Dept 5 is archived.
      (service as any).departmentService = {
        isArchivedById: jest.fn().mockResolvedValue(true),
      };
      (service as any).divisionService = {
        isArchivedById: jest.fn().mockResolvedValue(false),
      };
      return service;
    };

    it('allows a VIEW action on an archived entity', async () => {
      const service = build();
      await expect(
        service.checkOPermissions(
          { id: 1 } as User,
          5,
          EOperationPlanEntityType.DEPARTMENT,
          EPermissionAction.VIEW_OP_PLAN,
        ),
      ).resolves.toBeUndefined();
    });

    it('rejects a mutation on an archived entity with ENTITY_ARCHIVED', async () => {
      const service = build();
      await expect(
        service.checkOPermissions(
          { id: 1 } as User,
          5,
          EOperationPlanEntityType.DEPARTMENT,
          EPermissionAction.UPDATE_OP_PLAN,
        ),
      ).rejects.toThrow(
        new ForbiddenException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        ),
      );
    });
  });

  describe('assertMainNotArchivedById — entity-archived guard (edit paths)', () => {
    const build = (opts: { docArchived: boolean; entityArchived: boolean }) => {
      const service = Object.create(
        OperationPlanService.prototype,
      ) as OperationPlanService;
      (service as any).operationPlanRepository = {
        findOne: jest.fn().mockResolvedValue({
          isArchived: opts.docArchived,
          entityType: EOperationPlanEntityType.DEPARTMENT,
          entityId: 5,
        }),
      };
      (service as any).departmentService = {
        isArchivedById: jest.fn().mockResolvedValue(opts.entityArchived),
      };
      (service as any).divisionService = {
        isArchivedById: jest.fn().mockResolvedValue(false),
      };
      return service;
    };

    it('rejects when the ENTITY is archived even though the plan document is not (Finding B)', async () => {
      // editStart routes through here and never calls checkOPermissions, so
      // this is the only guard standing between an edit and an archived entity
      // whose plan document happens to still be live.
      const service = build({ docArchived: false, entityArchived: true });
      await expect(service.assertMainNotArchivedById('x')).rejects.toThrow(
        new ForbiddenException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.ENTITY_ARCHIVED,
        ),
      );
    });

    it('allows when neither the document nor the entity is archived', async () => {
      const service = build({ docArchived: false, entityArchived: false });
      await expect(
        service.assertMainNotArchivedById('x'),
      ).resolves.toBeUndefined();
    });
  });

  describe('create — year guard spans the conversion chain', () => {
    const YEAR = new Date().getFullYear() + 1;

    it('rejects when a conversion-linked predecessor already covers the year', async () => {
      const service = Object.create(
        OperationPlanService.prototype,
      ) as OperationPlanService;
      (service as any).getOpPlanEntity = jest
        .fn()
        .mockResolvedValue({ canHasAnOpPlan: true });
      (service as any).getAllowedOpYears = jest.fn().mockReturnValue([YEAR]);
      (service as any).checkOPermissions = jest
        .fn()
        .mockResolvedValue(undefined);
      // Creating for division 20; archived dept 10 was converted into it.
      (service as any).departmentService = {
        findArchivedConversionLinks: jest
          .fn()
          .mockResolvedValue([{ id: 10, convertedToDivisionId: 20 }]),
      };
      (service as any).divisionService = {
        findArchivedConversionLinks: jest.fn().mockResolvedValue([]),
      };
      // The archived predecessor (dept 10) already has a plan for YEAR;
      // division 20 itself has none.
      (service as any).operationPlanRepository = {
        getOPYearsByEntity: jest.fn((id: number) =>
          Promise.resolve(id === 10 ? [YEAR] : []),
        ),
      };

      await expect(
        service.create(
          {
            entityType: EOperationPlanEntityType.DIVISION,
            entityId: 20,
            year: YEAR,
          },
          { id: 1 } as User,
        ),
      ).rejects.toThrow(
        new BadRequestException(
          OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_ALREADY_EXISTS,
        ),
      );
    });
  });

  describe('assertEntityConvertible — conversion approval gate (AOP-4875)', () => {
    const CURRENT_YEAR = new Date().getFullYear();

    const build = (
      plans: { year: number; status: EOperationPlanStatus }[],
    ): OperationPlanService => {
      const service = Object.create(
        OperationPlanService.prototype,
      ) as OperationPlanService;
      (service as any).operationPlanRepository = {
        getPlanYearStatusesByEntity: jest.fn().mockResolvedValue(plans),
      };
      return service;
    };

    it('assertEntityConvertible rejects when a current-year plan is unapproved', async () => {
      const service = build([
        { year: CURRENT_YEAR, status: EOperationPlanStatus.DRAFT },
      ]);

      await expect(
        service.assertEntityConvertible(EOperationPlanEntityType.DEPARTMENT, 1),
      ).rejects.toThrow(
        new BadRequestException(
          ENTITY_CONVERSION_ERROR_VOCABULARY.CONVERSION_BLOCKED_UNAPPROVED_PLANS,
        ),
      );
    });

    it('passes when all current/future plans are cleared, executive-review or approved', async () => {
      const service = build([
        { year: CURRENT_YEAR - 1, status: EOperationPlanStatus.DRAFT }, // past — ignored
        { year: CURRENT_YEAR, status: EOperationPlanStatus.CLEARED },
        { year: CURRENT_YEAR + 1, status: EOperationPlanStatus.APPROVED },
      ]);

      await expect(
        service.assertEntityConvertible(EOperationPlanEntityType.DEPARTMENT, 1),
      ).resolves.toBeUndefined();
    });
  });
});

describe('OperationPlanService.getAllowedOpYears', () => {
  const buildService = (opYears?: { earliest: number; window: number }) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    (service as any).appConfigService = {
      generalSettingsConfig: { opYears },
    };
    return service;
  };

  it('extends the creation window 50 years into the future while keeping the rolling lower bound', () => {
    const currentYear = new Date().getFullYear();
    const service = buildService({ earliest: 2023, window: 4 });

    const years = (service as any).getAllowedOpYears() as number[];

    // Lower bound unchanged: rolling look-back anchored at next year, floored
    // at `earliest`.
    expect(years[0]).toBe(Math.max(2023, currentYear + 1 - 3));
    // Upper bound now reaches currentYear + 50 (template publish horizon).
    expect(years[years.length - 1]).toBe(currentYear + 50);
    expect(years).toContain(currentYear + 50);
    expect(years).not.toContain(currentYear + 51);
  });

  it('throws OPERATION_PLAN_CONFIG_NOT_FOUND when the window config is missing', () => {
    const service = buildService({ earliest: 0, window: 0 });

    expect(() => (service as any).getAllowedOpYears()).toThrow(
      new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_CONFIG_NOT_FOUND,
      ),
    );
  });
});

/**
 * AOP-6994: the approval-time render picks the renderer layout by plan kind. A
 * plan materialized from a template must not be handed to the legacy layouts —
 * they walk the hardcoded structure and produce a near-empty document for it.
 */
describe('OperationPlanService.saveOpPdf', () => {
  const buildService = (
    document: Record<string, unknown>,
  ): {
    service: OperationPlanService;
    generatePDF: jest.Mock;
    update: jest.Mock;
  } => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;

    const generatePDF = jest
      .fn()
      .mockResolvedValue({ fileName: 'plan-18-08-2026.pdf' });
    const update = jest.fn().mockResolvedValue(undefined);

    Object.assign(service, {
      operationPlanRepository: {
        findOne: jest.fn().mockResolvedValue(document),
        update,
      },
      pdfService: { generatePDF },
    });

    return { service, generatePDF, update };
  };

  const typeFor = async (document: Record<string, unknown>) => {
    const { service, generatePDF } = buildService({
      title: 'Department Plan of Ultramar for 2035',
      ...document,
    });

    await service.saveOpPdf('planId', 'token');

    return generatePDF.mock.calls[0][0].type;
  };

  it('asks for the template layout for a plan built from a template', async () => {
    await expect(
      typeFor({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        legacyOpPlan: false,
      }),
    ).resolves.toBe(EPdfType.OPERATIONAL_PLAN_FROM_TEMPLATE);
  });

  it('asks for the template layout for a subsidiary plan built from a template', async () => {
    // The template layout is one route for every entity type; the entity split
    // only exists between the two legacy layouts.
    await expect(
      typeFor({
        entityType: EOperationPlanEntityType.SUBSIDIARY,
        legacyOpPlan: false,
      }),
    ).resolves.toBe(EPdfType.OPERATIONAL_PLAN_FROM_TEMPLATE);
  });

  it('keeps the legacy layouts for a legacy plan', async () => {
    await expect(
      typeFor({
        entityType: EOperationPlanEntityType.DEPARTMENT,
        legacyOpPlan: true,
      }),
    ).resolves.toBe(EPdfType.OPERATIONAL_PLAN);

    await expect(
      typeFor({
        entityType: EOperationPlanEntityType.SUBSIDIARY,
        legacyOpPlan: true,
      }),
    ).resolves.toBe(EPdfType.SUBSIDIARY_OPERATIONAL_PLAN);
  });

  it('treats an untagged document as legacy, the way the schema default does', async () => {
    await expect(
      typeFor({ entityType: EOperationPlanEntityType.DIVISION }),
    ).resolves.toBe(EPdfType.OPERATIONAL_PLAN);
  });

  it('marks the plan as generating so the review screen waits for the file', async () => {
    const { service, update } = buildService({
      title: 'Department Plan of Ultramar for 2035',
      entityType: EOperationPlanEntityType.DEPARTMENT,
      legacyOpPlan: false,
    });

    await service.saveOpPdf('planId', 'token');

    expect(update).toHaveBeenCalledWith('planId', {
      pdfFilename: 'generating',
    });
  });
});

/**
 * AOP-6910 AC 10.a.iii.1 — the public, non-throwing archived-entity check that
 * backs both the reopen guard and the `belongsToArchivedEntity` flag on the
 * OP-plan detail response. Deliberately separate from
 * `assertMainNotArchivedById`, which throws the generic ENTITY_ARCHIVED.
 */
describe('OperationPlanService.belongsToArchivedEntity', () => {
  const buildService = (overrides: {
    department?: boolean;
    division?: boolean;
  }) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    const mocks = {
      departmentService: {
        isArchivedById: jest
          .fn()
          .mockResolvedValue(overrides.department ?? false),
      },
      divisionService: {
        isArchivedById: jest
          .fn()
          .mockResolvedValue(overrides.division ?? false),
      },
    };
    Object.assign(service, mocks);
    return { service, mocks };
  };

  it('marks a plan belonging to an archived entity', async () => {
    const { service, mocks } = buildService({ department: true });

    await expect(
      service.belongsToArchivedEntity(EOperationPlanEntityType.DEPARTMENT, 7),
    ).resolves.toBe(true);
    expect(mocks.departmentService.isArchivedById).toHaveBeenCalledWith(7);
  });

  it('marks a plan belonging to a live entity as not archived', async () => {
    const { service } = buildService({ department: false });

    await expect(
      service.belongsToArchivedEntity(EOperationPlanEntityType.DEPARTMENT, 7),
    ).resolves.toBe(false);
  });

  it('resolves an archived DIVISION through the division service', async () => {
    const { service, mocks } = buildService({ division: true });

    await expect(
      service.belongsToArchivedEntity(EOperationPlanEntityType.DIVISION, 3),
    ).resolves.toBe(true);
    expect(mocks.divisionService.isArchivedById).toHaveBeenCalledWith(3);
    expect(mocks.departmentService.isArchivedById).not.toHaveBeenCalled();
  });

  it('never treats a SUBSIDIARY plan as archived (no archive flow)', async () => {
    const { service, mocks } = buildService({
      department: true,
      division: true,
    });

    await expect(
      service.belongsToArchivedEntity(EOperationPlanEntityType.SUBSIDIARY, 9),
    ).resolves.toBe(false);
    expect(mocks.departmentService.isArchivedById).not.toHaveBeenCalled();
    expect(mocks.divisionService.isArchivedById).not.toHaveBeenCalled();
  });
});

/**
 * AOP-6910 AC 10.a.vi / AOP-7082 AC 10.d — a **conversion successor in either
 * direction** cannot create PAST-year OP plans: those years belong to the
 * archived predecessor's history. Manually-created entities keep the full
 * window, and the two directions must never read each other's flag — the
 * predecessor lookup is a reverse association per direction, so a crossed wire
 * would silently disable the restriction rather than fail loudly.
 */
describe('OperationPlanService.getAllowedOpYearsByEntityIdAndType', () => {
  const CURRENT_YEAR = new Date().getFullYear();
  const WINDOW = [
    CURRENT_YEAR - 2,
    CURRENT_YEAR - 1,
    CURRENT_YEAR,
    CURRENT_YEAR + 1,
  ];

  const buildService = (overrides: { converted?: boolean } = {}) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    const mocks = {
      operationPlanRepository: {
        getOPYearsByEntity: jest.fn().mockResolvedValue([]),
      },
      divisionService: {
        isConvertedFromDepartment: jest
          .fn()
          .mockResolvedValue(overrides.converted ?? false),
      },
      departmentService: {
        isConvertedFromDivision: jest
          .fn()
          .mockResolvedValue(overrides.converted ?? false),
      },
    };
    Object.assign(service, mocks);
    // The configured window is not under test — pin it so the filtering is.
    (service as any).getAllowedOpYears = jest.fn().mockReturnValue([...WINDOW]);
    return { service, mocks };
  };

  const allowedFor = (
    service: OperationPlanService,
    entityType: EOperationPlanEntityType,
  ) =>
    service.getAllowedOpYearsByEntityIdAndType(
      { entityId: 5 } as never,
      { entityType } as never,
    );

  it('excludes past years for a converted division', async () => {
    const { service, mocks } = buildService({ converted: true });

    const years = await allowedFor(service, EOperationPlanEntityType.DIVISION);

    expect(years).toEqual([CURRENT_YEAR, CURRENT_YEAR + 1]);
    expect(
      mocks.divisionService.isConvertedFromDepartment,
    ).toHaveBeenCalledWith(5);
  });

  it('keeps past years for a manual division', async () => {
    const { service } = buildService({ converted: false });

    const years = await allowedFor(service, EOperationPlanEntityType.DIVISION);

    expect(years).toEqual(WINDOW);
  });

  it('restricts past years for both conversion directions', async () => {
    const upgrade = buildService({ converted: true });
    const downgrade = buildService({ converted: true });

    const divisionYears = await allowedFor(
      upgrade.service,
      EOperationPlanEntityType.DIVISION,
    );
    const departmentYears = await allowedFor(
      downgrade.service,
      EOperationPlanEntityType.DEPARTMENT,
    );

    expect(divisionYears).toEqual([CURRENT_YEAR, CURRENT_YEAR + 1]);
    expect(departmentYears).toEqual([CURRENT_YEAR, CURRENT_YEAR + 1]);
    // Each direction asks its OWN reverse association, never the other's.
    expect(
      upgrade.mocks.divisionService.isConvertedFromDepartment,
    ).toHaveBeenCalledWith(5);
    expect(
      upgrade.mocks.departmentService.isConvertedFromDivision,
    ).not.toHaveBeenCalled();
    expect(
      downgrade.mocks.departmentService.isConvertedFromDivision,
    ).toHaveBeenCalledWith(5);
    expect(
      downgrade.mocks.divisionService.isConvertedFromDepartment,
    ).not.toHaveBeenCalled();
  });

  it('keeps past years for a manual department', async () => {
    const { service } = buildService({ converted: false });

    const years = await allowedFor(
      service,
      EOperationPlanEntityType.DEPARTMENT,
    );

    expect(years).toEqual(WINDOW);
  });

  it('never probes either flag for a SUBSIDIARY', async () => {
    const { service, mocks } = buildService({ converted: true });

    const years = await allowedFor(
      service,
      EOperationPlanEntityType.SUBSIDIARY,
    );

    // The predicate's fall-through: subsidiaries are never conversion successors.
    expect(years).toEqual(WINDOW);
    expect(
      mocks.divisionService.isConvertedFromDepartment,
    ).not.toHaveBeenCalled();
    expect(
      mocks.departmentService.isConvertedFromDivision,
    ).not.toHaveBeenCalled();
  });

  it('still removes years the entity already has a plan for', async () => {
    const { service, mocks } = buildService({ converted: true });
    mocks.operationPlanRepository.getOPYearsByEntity.mockResolvedValue([
      CURRENT_YEAR,
    ]);

    const years = await allowedFor(service, EOperationPlanEntityType.DIVISION);

    // Past years dropped by the restriction, CURRENT_YEAR dropped as taken.
    expect(years).toEqual([CURRENT_YEAR + 1]);
  });
});

/**
 * AOP-6910 AC 10.a.vi / AOP-7082 AC 10.d, server-side half. The year picker
 * hides past years for a conversion successor; this refuses them, so a direct
 * API call cannot back-fill a year the UI never offered. Same
 * `Object.create(prototype)` shape as above.
 */
describe('OperationPlanService.create — conversion-successor past-year guard', () => {
  const CURRENT_YEAR = new Date().getFullYear();

  const buildService = (overrides: { converted?: boolean } = {}) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    const mocks = {
      divisionService: {
        isConvertedFromDepartment: jest
          .fn()
          .mockResolvedValue(overrides.converted ?? false),
      },
      departmentService: {
        isConvertedFromDivision: jest
          .fn()
          .mockResolvedValue(overrides.converted ?? false),
      },
    };
    Object.assign(service, mocks);
    (service as any).getOpPlanEntity = jest
      .fn()
      .mockResolvedValue({ canHasAnOpPlan: true });
    (service as any).getAllowedOpYears = jest
      .fn()
      .mockReturnValue([CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1]);
    // Past the year gates the flow needs more collaborators; failing here proves
    // the guard let the request through.
    (service as any).getExistingOPYearsAcrossChain = jest
      .fn()
      .mockRejectedValue(new Error('reached the duplicate-year check'));
    return { service, mocks };
  };

  const create = (
    service: OperationPlanService,
    year: number,
    entityType = EOperationPlanEntityType.DIVISION,
  ) =>
    service.create(
      {
        entityType,
        entityId: 5,
        year,
      } as never,
      {} as never,
    );

  it('rejects a past year for a converted division', async () => {
    const { service, mocks } = buildService({ converted: true });

    await expect(create(service, CURRENT_YEAR - 1)).rejects.toThrow(
      new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_YEAR_NOT_ALLOWED,
      ),
    );
    expect(
      mocks.divisionService.isConvertedFromDepartment,
    ).toHaveBeenCalledWith(5);
  });

  it('allows the current year for a converted division', async () => {
    const { service } = buildService({ converted: true });

    // Reaches the duplicate-year check ⇒ the past-year guard did not fire.
    await expect(create(service, CURRENT_YEAR)).rejects.toThrow(
      'reached the duplicate-year check',
    );
  });

  it('allows a past year for a manually-created division', async () => {
    const { service } = buildService({ converted: false });

    await expect(create(service, CURRENT_YEAR - 1)).rejects.toThrow(
      'reached the duplicate-year check',
    );
  });

  it('rejects a past year for a downgraded department', async () => {
    const { service, mocks } = buildService({ converted: true });

    await expect(
      create(service, CURRENT_YEAR - 1, EOperationPlanEntityType.DEPARTMENT),
    ).rejects.toThrow(
      new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.OPERATION_PLAN_YEAR_NOT_ALLOWED,
      ),
    );
    expect(
      mocks.departmentService.isConvertedFromDivision,
    ).toHaveBeenCalledWith(5);
  });

  it('allows a past year for a manually-created department', async () => {
    const { service } = buildService({ converted: false });

    await expect(
      create(service, CURRENT_YEAR - 1, EOperationPlanEntityType.DEPARTMENT),
    ).rejects.toThrow('reached the duplicate-year check');
  });

  it('never probes the converted flag for a future year', async () => {
    const { service, mocks } = buildService({ converted: true });

    await expect(create(service, CURRENT_YEAR + 1)).rejects.toThrow(
      'reached the duplicate-year check',
    );
    expect(
      mocks.divisionService.isConvertedFromDepartment,
    ).not.toHaveBeenCalled();
  });
});
