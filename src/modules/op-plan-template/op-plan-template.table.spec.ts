import { BadRequestException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Unit tests for the generic Table template validation (AOP-6650 / AOP-6626
 * review follow-up). `validateTableElement` is the hard-invariant check run on
 * save: unique column uids within each Table element. Unlike the singleton
 * elements, a template may hold many Table elements, so each is checked
 * independently and uids may repeat across different tables. It operates on the
 * stored `sections` array, so we call it directly with a bare service.
 * Structural shape (1..11 columns) is DTO-enforced; labels by
 * `validateTableLabels`. Both are covered by the e2e suite.
 */
describe('OpPlanTemplateService — table element validation', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const validTable = (overrides: Record<string, unknown> = {}): any => ({
    uid: 't1',
    type: ETemplateItemType.TABLE,
    order: 1,
    label: 'Risks',
    required: false,
    columns: [
      { uid: 't1-c1', label: 'Risk' },
      { uid: 't1-c2', label: 'Mitigant' },
    ],
    ...overrides,
  });

  const sectionsWith = (...items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // `validateTableElement` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateTableElement: (s: unknown[]) => void;
      }
    ).validateTableElement(sections);

  it('accepts a single well-formed table element', () => {
    expect(() => validate(sectionsWith(validTable()))).not.toThrow();
  });

  it('is a no-op when there is no table element', () => {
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

  it('allows the same column uid across two different tables (uids are per-table)', () => {
    const sections = sectionsWith(
      validTable({ uid: 't1' }),
      validTable({ uid: 't2', order: 2 }),
    );
    // Both tables use column uids t1-c1/t1-c2 — identical across tables, which
    // is fine because uids are scoped per element.
    expect(() => validate(sections)).not.toThrow();
  });

  it('rejects duplicate column uids within one table', () => {
    const sections = sectionsWith(
      validTable({
        columns: [
          { uid: 'dup', label: 'Risk' },
          { uid: 'dup', label: 'Mitigant' },
        ],
      }),
    );
    expect(() => validate(sections)).toThrow(BadRequestException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.TABLE_DUPLICATE_COLUMN_UID,
      );
    }
  });
});
