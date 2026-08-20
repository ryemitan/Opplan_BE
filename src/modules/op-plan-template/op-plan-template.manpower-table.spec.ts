import { BadRequestException, ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Unit tests for the Manpower Table template validation (AOP-6609).
 * `validateManpowerTableElement` is the hard-invariant check run on save:
 * template-wide singleton + unique column uids. It operates on the stored
 * `sections` array, so we call it directly with a bare service (no repo/redis
 * needed). Structural shape (1..11 columns, non-empty labels, `required`
 * pinned true) is DTO-enforced and covered by the e2e suite.
 */
describe('OpPlanTemplateService — manpower table element validation', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  // The seven predefined columns (all mandatory). Typed loosely so tests can
  // mutate columns freely.
  const predefinedColumns = () => [
    {
      uid: 'mp-c1',
      label: '{Organization Entity Short Name}',
      mandatory: true,
    },
    { uid: 'mp-c0', label: 'Division/Department', mandatory: true },
    { uid: 'mp-c2', label: 'Current Staff {OP Year-1}', mandatory: true },
    { uid: 'mp-c3', label: 'Total {OP Year-1}', mandatory: true },
    { uid: 'mp-c4', label: 'Required Additional {OP Year}', mandatory: true },
    {
      uid: 'mp-c5',
      label: 'Total Required Additional {OP Year}',
      mandatory: true,
    },
    { uid: 'mp-c6', label: 'Total {OP Year}', mandatory: true },
  ];

  const validManpower = (overrides: Record<string, unknown> = {}): any => ({
    uid: 'mp1',
    type: ETemplateItemType.MANPOWER_TABLE,
    order: 1,
    label: 'Manpower',
    required: true,
    columns: predefinedColumns(),
    ...overrides,
  });

  const sectionsWith = (...items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // `validateManpowerTableElement` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateManpowerTableElement: (s: unknown[]) => void;
      }
    ).validateManpowerTableElement(sections);

  it('accepts a single well-formed manpower-table element', () => {
    expect(() => validate(sectionsWith(validManpower()))).not.toThrow();
  });

  it('is a no-op when there is no manpower-table element', () => {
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

  it('rejects a second manpower-table element even in another section', () => {
    const sections = [
      { uid: 's1', titleFormat: [], order: 1, items: [validManpower()] },
      {
        uid: 's2',
        titleFormat: [],
        order: 2,
        items: [validManpower({ uid: 'mp2' })],
      },
    ];
    expect(() => validate(sections)).toThrow(ConflictException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as ConflictException).getResponse()).toMatchObject(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.MANPOWER_TABLE_ALREADY_EXISTS,
      );
    }
  });

  it('rejects duplicate column uids', () => {
    const sections = sectionsWith(
      validManpower({
        columns: [
          { uid: 'dup', label: 'Total {OP Year}', mandatory: true },
          { uid: 'dup', label: 'Total {OP Year-1}', mandatory: true },
        ],
      }),
    );
    expect(() => validate(sections)).toThrow(BadRequestException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.MANPOWER_TABLE_DUPLICATE_COLUMN_UID,
      );
    }
  });
});
