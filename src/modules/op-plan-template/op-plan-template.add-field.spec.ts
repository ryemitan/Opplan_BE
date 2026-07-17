import { ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Unit tests for the "+ Add Field" template element (AOP-6768).
 * `validateAddFieldElement` is the hard-invariant check run on save: at most
 * one Add Field element *per section* (unlike the template-wide singletons such
 * as Work Programmes). Multiple Add Field elements may live in different
 * sections. `toItemEntities` is the read-model mapping: the element is never
 * numbered and carries no `label`/`required`. Both are exercised directly with
 * a bare service (no repo/redis needed).
 */
describe('OpPlanTemplateService — Add Field element', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const addField = (overrides: Record<string, unknown> = {}): any => ({
    uid: 'af1',
    type: ETemplateItemType.ADD_FIELD,
    order: 1,
    ...overrides,
  });

  const sectionWith = (uid: string, order: number, ...items: unknown[]) => ({
    uid,
    titleFormat: [],
    order,
    items,
  });

  // `validateAddFieldElement` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateAddFieldElement: (s: unknown[]) => void;
      }
    ).validateAddFieldElement(sections);

  // `toItemEntities` is private; reach it via a cast.
  const mapItems = (items: unknown[]) =>
    (
      service as unknown as {
        toItemEntities: (i: unknown[]) => Record<string, unknown>[];
      }
    ).toItemEntities(items);

  it('allows a section with no + Add Field element', () => {
    const subsection = {
      uid: 's-item',
      type: ETemplateItemType.SUBSECTION,
      order: 1,
      label: '',
      required: false,
      predefinedText: [],
    };
    expect(() => validate([sectionWith('s1', 1, subsection)])).not.toThrow();
  });

  it('allows one + Add Field element per section', () => {
    const sections = [
      sectionWith('s1', 1, addField({ uid: 'af1' })),
      sectionWith('s2', 2, addField({ uid: 'af2' })),
    ];
    expect(() => validate(sections)).not.toThrow();
  });

  it('rejects two + Add Field elements in one section', () => {
    const sections = [
      sectionWith(
        's1',
        1,
        addField({ uid: 'af1', order: 1 }),
        addField({ uid: 'af2', order: 2 }),
      ),
    ];
    expect(() => validate(sections)).toThrow(ConflictException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as ConflictException).getResponse()).toMatchObject({
        error_code:
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.ADD_FIELD_ALREADY_EXISTS.error_code,
      });
    }
  });

  it('maps a stored + Add Field element to the read model with no label/required/serialNumber', () => {
    const [entity] = mapItems([
      {
        uid: 'af1',
        type: ETemplateItemType.ADD_FIELD,
        order: 1,
        visibleForSubsidiary: true,
      },
    ]);

    expect(entity).toMatchObject({
      uid: 'af1',
      type: ETemplateItemType.ADD_FIELD,
      order: 1,
      visibleForSubsidiary: true,
    });
    expect(entity).not.toHaveProperty('label');
    expect(entity).not.toHaveProperty('required');
    expect(entity).not.toHaveProperty('serialNumber');
  });
});
