import { BadRequestException, ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Unit tests for the Risks and Mitigants Table template validation (AOP-6776).
 * `validateRisksMitigantsTableElement` is the hard-invariant check run on save:
 * template-wide singleton + unique column uids. It operates on the stored
 * `sections` array, so we call it directly with a bare service (no repo/redis
 * needed). Structural shape (2..11 columns, non-empty labels, boolean
 * `required`) is DTO-enforced and covered by the e2e suite.
 */
describe('OpPlanTemplateService — risks and mitigants table element validation', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  // The two predefined columns (both mandatory). Typed loosely so tests can
  // mutate columns freely.
  const predefinedColumns = () => [
    { uid: 'rm-c1', label: 'Risks', mandatory: true },
    { uid: 'rm-c2', label: 'Mitigants', mandatory: true },
  ];

  const validRisksMitigants = (
    overrides: Record<string, unknown> = {},
  ): any => ({
    uid: 'rm1',
    type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
    order: 1,
    label: 'Risks and Mitigants',
    required: false,
    columns: predefinedColumns(),
    ...overrides,
  });

  const sectionsWith = (...items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // `validateRisksMitigantsTableElement` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateRisksMitigantsTableElement: (s: unknown[]) => void;
      }
    ).validateRisksMitigantsTableElement(sections);

  it('accepts a single well-formed risks-mitigants-table element', () => {
    expect(() => validate(sectionsWith(validRisksMitigants()))).not.toThrow();
  });

  it('is a no-op when there is no risks-mitigants-table element', () => {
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

  it('rejects a second risks-mitigants-table element even in another section', () => {
    const sections = [
      {
        uid: 's1',
        titleFormat: [],
        order: 1,
        items: [validRisksMitigants()],
      },
      {
        uid: 's2',
        titleFormat: [],
        order: 2,
        items: [validRisksMitigants({ uid: 'rm2' })],
      },
    ];
    expect(() => validate(sections)).toThrow(ConflictException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as ConflictException).getResponse()).toMatchObject(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.RISKS_MITIGANTS_TABLE_ALREADY_EXISTS,
      );
    }
  });

  it('rejects duplicate column uids', () => {
    const sections = sectionsWith(
      validRisksMitigants({
        columns: [
          { uid: 'dup', label: 'Risks', mandatory: true },
          { uid: 'dup', label: 'Mitigants', mandatory: true },
        ],
      }),
    );
    expect(() => validate(sections)).toThrow(BadRequestException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject(
        OP_PLAN_TEMPLATE_ERROR_VOCABULARY.RISKS_MITIGANTS_TABLE_DUPLICATE_COLUMN_UID,
      );
    }
  });
});
