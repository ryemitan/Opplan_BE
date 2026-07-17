import { ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Unit tests for the Work Programmes template element (AOP-6610).
 * `validateWorkProgrammesElement` is the hard-invariant check run on save: a
 * template-wide singleton. The element carries no payload (the work programme
 * tables are fixed in code — AOP-6181), so there is nothing else to validate
 * (structural `required` pinned true is DTO-enforced and covered by the e2e
 * suite). `toItemEntities` is the read-model mapping: the element is always
 * mandatory and never numbered. Both are exercised directly with a bare
 * service (no repo/redis needed).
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
  });
});
