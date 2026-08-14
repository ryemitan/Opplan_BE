import { BadRequestException } from '@nestjs/common';
import { OperationPlanValidationService } from './operation-plan-validation.service';
import { OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY as VOCAB } from '../../common/error-vocabularies/operation-plan-validation.error.vocabulary';
import {
  EOperationPlanEntityType,
  EOperationPlanSubsectionEntityType,
} from '../../common/enums/operation-plan.enum';

/**
 * Unit tests for the flag-driven validation engine (AOP-6708 Phase 2).
 *
 * The service is instantiated via `Object.create(prototype)` — the template
 * (`legacyOpPlan === false`) path is synchronous and uses only prototype
 * helpers, so no constructor deps are needed. Fixtures are hand-built OP
 * documents; sections are keyed by opaque (uid-like) keys to prove the engine
 * resolves parts by populated field, not by `sectionN`.
 */
describe('OperationPlanValidationService — flag-driven engine', () => {
  const service = Object.create(
    OperationPlanValidationService.prototype,
  ) as OperationPlanValidationService;

  // The submit guard (validateNoRetiredTiers) calls assessmentLevelService;
  // stub it to "no retired tiers" so the completeness fixtures below pass
  // through it untouched. The guard's own behaviour is tested separately.
  (
    service as unknown as { assessmentLevelService: unknown }
  ).assessmentLevelService = {
    getRetiredTierLevelIds: jest.fn().mockResolvedValue([]),
  };

  const base = (overrides: Record<string, unknown> = {}): any => ({
    title: 'OP Plan',
    year: 2027,
    entityId: 1,
    entityType: EOperationPlanEntityType.DEPARTMENT,
    ...overrides,
  });

  // A valid OP-Plan-Elements tree: a Key Activity with a Step, all mandatory
  // node fields present (so `traverseEntities` reports no missing fields).
  const validEntities = () => [
    {
      type: EOperationPlanSubsectionEntityType.ACTIVITY,
      item: { id: 1, name: 'Key Activity' },
      objective: { id: 1, name: 'Objective' },
      budget: 100,
      tierTrackingLevel: [{ id: 1 }],
      children: [
        {
          type: EOperationPlanSubsectionEntityType.STEP,
          item: { id: 2, name: 'Step' },
          description: 'do the thing',
          manpower: [{ id: 1 }],
          outcomes: 'an outcome',
          timeline: 1,
          measure: 'a measure',
          targetNumber: 5,
          tierTrackingLevel: [{ id: 1 }],
          tracking: 'tracked',
          plannedTime: 1,
          plannedTimeUnit: 'days',
        },
      ],
    },
  ];

  const validKeyProcessesTable = () => ({
    columns: [{ header: 'Key Processes', accessorKey: 'kp' }],
    data: [{ kp: 'a filled key process' }],
  });

  // A template plan whose four built-in breakers are all satisfied.
  const fullValidSections = () => ({
    'uid-elements': { entities: validEntities() },
    'uid-budget': { budgetData: { categories: [] } },
    'uid-manpower': { manpower: [{ id: 1 }] },
    'uid-kp': { keyProcessesTable: validKeyProcessesTable() },
  });

  // Reproduces a REAL materialized plan: the shared Section schema declares
  // `entities` / `manpower` as array fields, which Mongoose auto-initializes to
  // `[]` on EVERY section — so the first section (Overview) carries empty arrays
  // even though the real content lives in later sections. Part resolution must
  // aggregate populated sections, not pick the first section that has the field.
  const materializedShapedSections = () => ({
    'uid-overview': {
      title: 'Overview',
      entities: [],
      manpower: [],
      content: [],
    },
    'uid-elements': {
      title: 'Elements',
      entities: validEntities(),
      manpower: [],
    },
    'uid-budget': {
      title: 'Budget',
      entities: [],
      manpower: [],
      budgetData: { categories: [] },
    },
    'uid-manpower': {
      title: 'Manpower',
      entities: [],
      manpower: [{ id: 1 }],
    },
    'uid-kp': {
      title: 'Key Processes',
      entities: [],
      manpower: [],
      keyProcessesTable: validKeyProcessesTable(),
    },
  });

  it('dispatches to the new engine only for template plans', async () => {
    // Template plan (empty) → new engine → OP Plan Elements breaker code.
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: false, sections: {} }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.OP_PLAN_ELEMENTS_MISSING));

    // Same shape, legacyOpPlan:true → legacy positional validators → SECTION code.
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: true, sections: {} }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.SECTION_1_NOT_FOUND));
  });

  it('a plan with an absent legacyOpPlan flag runs the legacy validators', async () => {
    // Absent flag must NOT hit the new engine (safe default = legacy).
    await expect(
      service.validateOperationPlanForReview(base({ sections: {} })),
    ).rejects.toThrow(new BadRequestException(VOCAB.SECTION_1_NOT_FOUND));
  });

  it('template plan without OP Plan Elements is rejected', async () => {
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          sections: { 'uid-budget': { budgetData: { categories: [] } } },
        }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.OP_PLAN_ELEMENTS_MISSING));
  });

  it('template plan without an Activity→Step is rejected', async () => {
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          sections: {
            'uid-elements': {
              entities: [
                {
                  type: EOperationPlanSubsectionEntityType.ACTIVITY,
                  item: { id: 1, name: 'KA' },
                  objective: { id: 1, name: 'Obj' },
                  budget: 1,
                  tierTrackingLevel: [{ id: 1 }],
                  children: [],
                },
              ],
            },
          },
        }),
      ),
    ).rejects.toThrow(
      new BadRequestException(VOCAB.OP_PLAN_ELEMENTS_NO_ACTIVITY_STEP),
    );
  });

  it('template plan without Budget is rejected', async () => {
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          sections: {
            'uid-elements': { entities: validEntities() },
            'uid-manpower': { manpower: [{ id: 1 }] },
            'uid-kp': { keyProcessesTable: validKeyProcessesTable() },
          },
        }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.BUDGET_MISSING));
  });

  it('template plan without Manpower rows is rejected', async () => {
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          sections: {
            'uid-elements': { entities: validEntities() },
            'uid-budget': { budgetData: { categories: [] } },
            'uid-kp': { keyProcessesTable: validKeyProcessesTable() },
          },
        }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.MANPOWER_MISSING));
  });

  it('template plan with an empty Key Processes table is rejected', async () => {
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          sections: {
            'uid-elements': { entities: validEntities() },
            'uid-budget': { budgetData: { categories: [] } },
            'uid-manpower': { manpower: [{ id: 1 }] },
            'uid-kp': {
              keyProcessesTable: {
                columns: [{ header: 'Key Processes', accessorKey: 'kp' }],
                data: [],
              },
            },
          },
        }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.KEY_PROCESSES_INVALID));
  });

  it('subsidiary plan is validated on the Work Programmes part only', async () => {
    // Work Programmes present → passes (even without the other parts).
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
          sections: { 'uid-wp': { workPrograms: [] } },
        }),
      ),
    ).resolves.toBeUndefined();

    // No Work Programmes part → rejected.
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
          sections: { 'uid-x': { entities: [] } },
        }),
      ),
    ).rejects.toThrow(
      new BadRequestException(VOCAB.WORK_PROGRAMMES_REQUIRED_FOR_SUBSIDIARY),
    );
  });

  it('relaxable parts are not required', async () => {
    // All four breakers satisfied, no Work Programmes / Risks / Overview → passes.
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: false, sections: fullValidSections() }),
      ),
    ).resolves.toBeUndefined();
  });

  it('resolves built-in parts across sections despite empty array fields on earlier sections', async () => {
    // Regression: on a real materialized plan every section carries `entities:[]`
    // and `manpower:[]` (Mongoose array defaults). Resolution must aggregate the
    // populated sections, not read the first section (Overview) that merely has
    // the field — otherwise a fully-filled plan can never pass OP Plan Elements.
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: false, sections: materializedShapedSections() }),
      ),
    ).resolves.toBeUndefined();
  });

  it('rejects OP Plan Elements when no section holds a populated entities array', async () => {
    const sections = materializedShapedSections();
    sections['uid-elements'].entities = [];
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: false, sections }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.OP_PLAN_ELEMENTS_MISSING));
  });

  it('rejects Manpower when no section holds a populated manpower array', async () => {
    const sections = materializedShapedSections();
    sections['uid-manpower'].manpower = [];
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: false, sections }),
      ),
    ).rejects.toThrow(new BadRequestException(VOCAB.MANPOWER_MISSING));
  });

  it('subsidiary plan with only null workPrograms fields (no real WP section) is rejected', async () => {
    // The Section schema defaults `workPrograms` to `null`, so a `!== undefined`
    // gate would pass vacuously. Only a materialized WP section carries an array.
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
          sections: {
            'uid-a': { workPrograms: null },
            'uid-b': { entities: [] },
          },
        }),
      ),
    ).rejects.toThrow(
      new BadRequestException(VOCAB.WORK_PROGRAMMES_REQUIRED_FOR_SUBSIDIARY),
    );
  });

  const filledRichText = () => ({
    root: { children: [{ type: 'text', text: 'filled' }] },
  });

  it('enforces a stamped required optional element', async () => {
    // Built-in breakers satisfied; a required-but-empty Subsection is rejected,
    // with an error naming the element type + section.
    const sections = {
      ...fullValidSections(),
      'uid-overview': {
        title: 'Overview',
        content: [{ type: 'subsection', value: {}, required: true }],
      },
    };
    const error = await service
      .validateOperationPlanForReview(base({ legacyOpPlan: false, sections }))
      .catch((e) => e);

    expect(error).toBeInstanceOf(BadRequestException);
    const body = error.getResponse() as {
      error_code: number;
      message: string;
      elementType: string;
      sectionName: string;
    };
    expect(body.error_code).toBe(VOCAB.REQUIRED_ELEMENT_NOT_FILLED.error_code);
    expect(body.message).toContain('Subsection');
    expect(body.message).toContain('Overview');
    expect(body).toMatchObject({
      elementType: 'Subsection',
      sectionName: 'Overview',
    });
  });

  it('a filled required optional element passes', async () => {
    const sections = {
      ...fullValidSections(),
      'uid-overview': {
        content: [
          { type: 'subsection', value: filledRichText(), required: true },
        ],
      },
    };
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: false, sections }),
      ),
    ).resolves.toBeUndefined();
  });

  it('subsidiary plan does not enforce a subsidiary-hidden required element', async () => {
    // The template flags Budget required, but Budget is hidden for subsidiaries,
    // so it is never materialized/stamped onto the plan → not enforced.
    await expect(
      service.validateOperationPlanForReview(
        base({
          legacyOpPlan: false,
          entityType: EOperationPlanEntityType.SUBSIDIARY,
          sections: { 'uid-wp': { workPrograms: [{ id: 1 }] } },
        }),
      ),
    ).resolves.toBeUndefined();
  });

  // ── Configurable Work Programmes lifecycle (AOP-6181) ──────────────────────

  it('detects content in a configurable Work Programmes section', () => {
    const hasContent = (workPrograms: unknown[]): boolean =>
      (
        service as unknown as {
          hasWorkProgramContent: (wp: unknown[]) => boolean;
        }
      ).hasWorkProgramContent(workPrograms);

    expect(
      hasContent([
        {
          name: 'Pillar 1',
          tables: [{ uid: 't1', data: [{ i: filledRichText() }] }],
        },
      ]),
    ).toBe(true);
    expect(
      hasContent([
        { name: 'Pillar 1', tables: [{ uid: 't1', data: [{ i: {} }] }] },
      ]),
    ).toBe(false);
  });

  it('rejects a required Work Programmes table with no filled row', async () => {
    const sections = {
      ...fullValidSections(),
      'uid-wp': {
        title: 'Work Programmes',
        workPrograms: [
          {
            name: 'Pillar 1',
            tables: [{ uid: 't1', required: true, data: [{ i: {} }] }],
          },
        ],
      },
    };
    const error = await service
      .validateOperationPlanForReview(base({ legacyOpPlan: false, sections }))
      .catch((e) => e);

    expect(error).toBeInstanceOf(BadRequestException);
    const body = error.getResponse() as {
      error_code: number;
      elementType: string;
    };
    expect(body.error_code).toBe(VOCAB.REQUIRED_ELEMENT_NOT_FILLED.error_code);
    expect(body.elementType).toBe('Work Programmes table');
  });

  it('passes when required Work Programmes tables are filled', async () => {
    const sections = {
      ...fullValidSections(),
      'uid-wp': {
        title: 'Work Programmes',
        workPrograms: [
          {
            name: 'Pillar 1',
            tables: [
              { uid: 't1', required: true, data: [{ i: filledRichText() }] },
              // An empty OPTIONAL table is fine.
              { uid: 't2', required: false, data: [{ i: {} }] },
            ],
          },
        ],
      },
    };
    await expect(
      service.validateOperationPlanForReview(
        base({ legacyOpPlan: false, sections }),
      ),
    ).resolves.toBeUndefined();
  });

  describe('validateNoRetiredTiers (AOP-1234 submit guard)', () => {
    // A minimal sections tree carrying tierTrackingLevel tags at some depth.
    const sectionsWithTiers = (ids: number[]) => ({
      section4: {
        entities: [{ tierTrackingLevel: ids.map((id) => ({ id })) }],
      },
    });

    const withGuard = (retired: number[]) => {
      const svc = Object.create(
        OperationPlanValidationService.prototype,
      ) as any;
      svc.assessmentLevelService = {
        getRetiredTierLevelIds: jest.fn().mockResolvedValue(retired),
      };
      return svc;
    };

    it('rejects a plan that tags a retired tier', async () => {
      const svc = withGuard([7]);
      await expect(
        svc.validateNoRetiredTiers({ sections: sectionsWithTiers([5, 7]) }),
      ).rejects.toThrow(
        new BadRequestException(VOCAB.OP_REFERENCES_RETIRED_TIER),
      );
      expect(
        svc.assessmentLevelService.getRetiredTierLevelIds,
      ).toHaveBeenCalledWith([5, 7]);
    });

    it('passes when every tagged tier is active', async () => {
      const svc = withGuard([]);
      await expect(
        svc.validateNoRetiredTiers({ sections: sectionsWithTiers([5, 6]) }),
      ).resolves.toBeUndefined();
    });

    it('skips the lookup when the plan tags no tiers', async () => {
      const svc = withGuard([]);
      await expect(
        svc.validateNoRetiredTiers({ sections: {} }),
      ).resolves.toBeUndefined();
      expect(
        svc.assessmentLevelService.getRetiredTierLevelIds,
      ).not.toHaveBeenCalled();
    });
  });
});
