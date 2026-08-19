import { BadRequestException, ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
// Aliased: the describe block defines a local `validate` (the private
// service-method cast); this is class-validator's DTO validator.
import { validate as validateDto } from 'class-validator';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { ETemplateTitleToken } from './enums/template-title-token.enum';
import {
  WorkProgrammesItemDto,
  WorkProgrammePillarDto,
  WorkProgrammePillarTableDto,
  WorkProgrammePillarColumnDto,
} from './dto/template-item.dto';
import { WorkProgrammesItem } from './types/template-item.type';
import { buildDefaultTemplateStructure } from './utils/default-template-structure.util';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

/**
 * Unit tests for the Work Programmes template element (AOP-6610 singleton +
 * AOP-6181 configurable payload). `validateWorkProgrammesElement` is the
 * hard-invariant check run on save: a template-wide singleton plus
 * uid-uniqueness across the pillar/table/column payload. Field-level rules
 * (caps, non-empty column labels) are DTO-enforced and exercised directly with
 * `plainToInstance` + `validate`; pillar-name / table-label completeness is a
 * publish-time concern (draft-empty is allowed on save). `toItemEntities` is
 * the read-model mapping: the element is always mandatory and never numbered.
 */
describe('OpPlanTemplateService — Work Programmes element', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const validWorkProgrammes = (
    overrides: Record<string, unknown> = {},
  ): any => ({
    uid: 'wp1',
    type: ETemplateItemType.WORK_PROGRAMMES,
    order: 1,
    label: 'Work Programmes',
    required: true,
    ...overrides,
  });

  const sectionsWith = (...items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // `validateWorkProgrammesElement` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateWorkProgrammesElement: (s: unknown[]) => void;
      }
    ).validateWorkProgrammesElement(sections);

  // `toItemEntities` is private; reach it via a cast.
  const mapItems = (items: unknown[]) =>
    (
      service as unknown as {
        toItemEntities: (i: unknown[]) => Record<string, unknown>[];
      }
    ).toItemEntities(items);

  it('accepts a single Work Programmes element', () => {
    expect(() => validate(sectionsWith(validWorkProgrammes()))).not.toThrow();
  });

  it('is a no-op when there is no Work Programmes element', () => {
    const subsection = {
      uid: 's-item',
      type: ETemplateItemType.SUBSECTION,
      order: 1,
      label: '',
      required: false,
      predefinedText: [],
    };
    expect(() => validate(sectionsWith(subsection))).not.toThrow();
  });

  it('rejects a second Work Programmes element with WORK_PROGRAMMES_ALREADY_EXISTS', () => {
    const sections = [
      { uid: 's1', titleFormat: [], order: 1, items: [validWorkProgrammes()] },
      {
        uid: 's2',
        titleFormat: [],
        order: 2,
        items: [validWorkProgrammes({ uid: 'wp2' })],
      },
    ];
    expect(() => validate(sections)).toThrow(ConflictException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as ConflictException).getResponse()).toMatchObject({
        error_code:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.WORK_PROGRAMMES_ALREADY_EXISTS
            .error_code,
      });
    }
  });

  it('maps a stored Work Programmes element to the read model with required true and no serialNumber', () => {
    // No `label`/`required` on the stored item — the mapping must default
    // `label` to '' and force `required` true regardless of what was stored.
    const [entity] = mapItems([
      {
        uid: 'wp1',
        type: ETemplateItemType.WORK_PROGRAMMES,
        order: 1,
      },
    ]);

    expect(entity).toMatchObject({
      uid: 'wp1',
      type: ETemplateItemType.WORK_PROGRAMMES,
      order: 1,
      label: '',
      required: true,
    });
    expect(entity).not.toHaveProperty('serialNumber');
    expect(entity).not.toHaveProperty('columns');
    // No configurable payload stored → empty pillars in the read model.
    expect(entity).toMatchObject({ pillars: [] });
  });

  it('passes the configurable pillars through to the read model', () => {
    // Regression for the read-model gap: the write path stored `pillars` but
    // `toItemEntities` dropped them, so the FE could never read back what it
    // saved (found in live QA).
    const [entity] = mapItems([
      {
        uid: 'wp1',
        type: ETemplateItemType.WORK_PROGRAMMES,
        order: 1,
        pillars: [
          {
            uid: 'p1',
            order: 1,
            name: 'Pillar 1',
            tables: [
              {
                uid: 't1',
                order: 1,
                required: true,
                label: [{ kind: 'text', value: 'Strategic' }],
                columns: [{ uid: 'c1', label: 'Initiative', tooltip: 'hint' }],
              },
            ],
            assignedEntities: [{ id: 1, entityType: 'Division' }],
          },
        ],
      },
    ]);

    expect(entity).toMatchObject({
      uid: 'wp1',
      type: ETemplateItemType.WORK_PROGRAMMES,
      pillars: [
        {
          uid: 'p1',
          name: 'Pillar 1',
          tables: [{ uid: 't1', required: true }],
          assignedEntities: [{ id: 1, entityType: 'Division' }],
        },
      ],
    });
  });

  // ── AOP-6181 configurable payload ─────────────────────────────────────────

  const column = (uid: string, overrides: Record<string, unknown> = {}) => ({
    uid,
    label: 'Column',
    tooltip: 'help',
    ...overrides,
  });

  const table = (uid: string, overrides: Record<string, unknown> = {}) => ({
    uid,
    order: 1,
    required: false,
    label: [
      { kind: 'text', value: 'Strategic Initiatives: to be provided by ' },
      { kind: 'token', token: ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES },
    ],
    columns: [column(`${uid}-c1`), column(`${uid}-c2`)],
    ...overrides,
  });

  const pillar = (uid: string, overrides: Record<string, unknown> = {}) => ({
    uid,
    order: 1,
    name: 'Pillar 1: Promote Intra-Africa trade',
    tables: [table(`${uid}-t1`)],
    assignedEntities: [
      { id: 1, entityType: EOperationPlanEntityType.DIVISION },
    ],
    ...overrides,
  });

  const wpDto = (overrides: Record<string, unknown> = {}) => ({
    uid: 'wp1',
    type: ETemplateItemType.WORK_PROGRAMMES,
    order: 1,
    label: 'Work Programmes',
    required: true,
    pillars: [pillar('p1')],
    ...overrides,
  });

  it('persists a configurable Work Programmes payload', async () => {
    // A fully-formed payload passes both DTO validation and the save-time
    // service invariant (nothing throws, no validation errors).
    const errors = await validateDto(
      plainToInstance(WorkProgrammesItemDto, wpDto()),
    );
    expect(errors).toHaveLength(0);
    expect(() => validate(sectionsWith(wpDto()))).not.toThrow();
  });

  it('rejects payloads exceeding pillar/table/column caps', async () => {
    const tooManyColumns = plainToInstance(WorkProgrammePillarTableDto, {
      ...table('t'),
      columns: Array.from({ length: 12 }, (_, i) => column(`c${i}`)),
    });
    const tooManyTables = plainToInstance(WorkProgrammePillarDto, {
      ...pillar('p'),
      tables: Array.from({ length: 1000 }, (_, i) => table(`t${i}`)),
    });
    const tooManyPillars = plainToInstance(WorkProgrammesItemDto, {
      ...wpDto(),
      pillars: Array.from({ length: 1000 }, (_, i) => pillar(`p${i}`)),
    });
    const tooManyAssignedEntities = plainToInstance(WorkProgrammePillarDto, {
      ...pillar('p'),
      assignedEntities: Array.from({ length: 1000 }, (_, i) => ({
        id: i + 1,
        entityType: EOperationPlanEntityType.DIVISION,
      })),
    });

    expect(
      (await validateDto(tooManyColumns)).some((e) => e.property === 'columns'),
    ).toBe(true);
    expect(
      (await validateDto(tooManyTables)).some((e) => e.property === 'tables'),
    ).toBe(true);
    expect(
      (await validateDto(tooManyPillars)).some((e) => e.property === 'pillars'),
    ).toBe(true);
    expect(
      (await validateDto(tooManyAssignedEntities)).some(
        (e) => e.property === 'assignedEntities',
      ),
    ).toBe(true);
  });

  it('rejects duplicate uids within the element', () => {
    // Two columns in one table share a uid — one flat namespace across the
    // whole element, so it must be rejected.
    const sections = sectionsWith(
      wpDto({
        pillars: [
          pillar('p1', {
            tables: [
              table('t1', { columns: [column('same'), column('same')] }),
            ],
          }),
        ],
      }),
    );
    expect(() => validate(sections)).toThrow(BadRequestException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject({
        error_code:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.WORK_PROGRAMMES_DUPLICATE_UID
            .error_code,
      });
    }
  });

  it('enforces column label at save but allows draft-empty name and table label', async () => {
    const emptyColumnLabel = await validateDto(
      plainToInstance(WorkProgrammePillarColumnDto, { uid: 'c1', label: '' }),
    );
    expect(emptyColumnLabel.some((e) => e.property === 'label')).toBe(true);

    // A draft pillar: empty name + a table with no label yet — both allowed.
    const draftPillar = await validateDto(
      plainToInstance(WorkProgrammePillarDto, {
        ...pillar('p1'),
        name: '',
        tables: [table('t1', { label: undefined })],
      }),
    );
    expect(draftPillar).toHaveLength(0);
  });

  it('seeds the default Work Programmes element label and its pillars', () => {
    const structure = buildDefaultTemplateStructure([
      'Pillar 1',
      'Pillar 2',
      'Pillar 3',
      'Pillar 4',
    ]);
    const wpItem = structure.sections
      .flatMap((section) => section.items)
      .find(
        (item): item is WorkProgrammesItem =>
          item.type === ETemplateItemType.WORK_PROGRAMMES,
      );

    expect(wpItem?.label).toBe(
      'KEY STRATEGIC INITIATIVES & ACTIVITIES (AT THE CORPORATE LEVEL) ' +
        'UNDER THE RELEVANT STRATEGIC PILLARS/OBJECTIVES: TIER 1',
    );
    // AOP-7079: an element with no pillars renders as an empty section in the
    // builder and fails publish validation.
    expect(wpItem?.pillars?.map((pillar) => pillar.name)).toEqual([
      'Pillar 1',
      'Pillar 2',
      'Pillar 3',
      'Pillar 4',
    ]);
  });
});
