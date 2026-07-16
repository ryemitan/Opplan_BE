import { ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';

/**
 * Unit tests for the OP Plan Elements template element (AOP-6608).
 * `validateOpPlanElementsElement` is the hard-invariant check run on save: a
 * template-wide singleton. The element carries no payload, so there is nothing
 * else to validate (structural `required` pinned true is DTO-enforced and
 * covered by the e2e suite). `toItemEntities` is the read-model mapping: the
 * element is always mandatory and never numbered. Both are exercised directly
 * with a bare service (no repo/redis needed).
 */
describe('OpPlanTemplateService — OP Plan Elements element', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const validOpPlanElements = (
    overrides: Record<string, unknown> = {},
  ): any => ({
    uid: 'ope1',
    type: ETemplateItemType.OP_PLAN_ELEMENTS,
    order: 1,
    label: 'OP Plan Elements',
    required: true,
    ...overrides,
  });

  const sectionsWith = (...items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // `validateOpPlanElementsElement` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateOpPlanElementsElement: (s: unknown[]) => void;
      }
    ).validateOpPlanElementsElement(sections);

  // `toItemEntities` is private; reach it via a cast.
  const mapItems = (items: unknown[]) =>
    (
      service as unknown as {
        toItemEntities: (i: unknown[]) => Record<string, unknown>[];
      }
    ).toItemEntities(items);

  it('accepts a single OP Plan Elements element', () => {
    expect(() => validate(sectionsWith(validOpPlanElements()))).not.toThrow();
  });

  it('is a no-op when there is no OP Plan Elements element', () => {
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

  it('rejects a second OP Plan Elements element with OP_PLAN_ELEMENTS_ALREADY_EXISTS', () => {
    const sections = [
      { uid: 's1', titleFormat: [], order: 1, items: [validOpPlanElements()] },
      {
        uid: 's2',
        titleFormat: [],
        order: 2,
        items: [validOpPlanElements({ uid: 'ope2' })],
      },
    ];
    expect(() => validate(sections)).toThrow(ConflictException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as ConflictException).getResponse()).toMatchObject({
        error_code: 231,
      });
    }
  });

  it('maps a stored OP Plan Elements element to the read model with required true and no serialNumber', () => {
    // No `label`/`required` on the stored item — the mapping must default
    // `label` to '' and force `required` true regardless of what was stored.
    const [entity] = mapItems([
      {
        uid: 'ope1',
        type: ETemplateItemType.OP_PLAN_ELEMENTS,
        order: 1,
      },
    ]);

    expect(entity).toMatchObject({
      uid: 'ope1',
      type: ETemplateItemType.OP_PLAN_ELEMENTS,
      order: 1,
      label: '',
      required: true,
    });
    expect(entity).not.toHaveProperty('serialNumber');
    expect(entity).not.toHaveProperty('columns');
  });
});
