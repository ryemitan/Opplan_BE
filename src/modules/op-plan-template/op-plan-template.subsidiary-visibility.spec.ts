import { BadRequestException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { OP_PLAN_TEMPLATE_ERROR_VOCABULARY } from '@common/error-vocabularies/op-plan-template.error.vocabulary';

/**
 * Unit tests for the subsidiary-visibility flags (AOP-6736).
 * `applySubsidiaryVisibilityDefaults` is the pre-validation normalization run
 * on every bulk save: absent `visibleForSubsidiary` flags default to false,
 * and the Work Programmes element — always available to Subsidiaries — is
 * silently forced to true together with the section that contains it.
 * `toItemEntities` / `toSectionEntity` are the read-model mappings: absent
 * stored flags read as false (docs predating the backfill DCR), Work
 * Programmes is always visible, and the incompatible elements (Budget,
 * Manpower Table, OP Plan Elements) are always hidden. All are exercised
 * directly with a bare service (no repo/redis needed). The rejection rules
 * (incompatible flagged visible, only-incompatible section, at-least-one
 * visible element) are covered by the `validateSubsidiaryVisibility` block
 * below; the HTTP envelope is e2e-owned.
 */
describe('OpPlanTemplateService — subsidiary visibility', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const item = (
    type: ETemplateItemType,
    overrides: Record<string, unknown> = {},
  ): any => ({
    uid: `item-${type}`,
    type,
    order: 1,
    label: '',
    required: false,
    ...overrides,
  });

  const section = (
    items: unknown[],
    overrides: Record<string, unknown> = {},
  ): any => ({
    uid: 'section-1',
    titleFormat: [],
    order: 1,
    items,
    ...overrides,
  });

  // `applySubsidiaryVisibilityDefaults` is private; reach it via a cast.
  const applyDefaults = (sections: unknown[]) =>
    (
      service as unknown as {
        applySubsidiaryVisibilityDefaults: (s: unknown[]) => void;
      }
    ).applySubsidiaryVisibilityDefaults(sections);

  // `validateSubsidiaryVisibility` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateSubsidiaryVisibility: (s: unknown[]) => void;
      }
    ).validateSubsidiaryVisibility(sections);

  // `toItemEntities` is private; reach it via a cast.
  const mapItems = (items: unknown[]) =>
    (
      service as unknown as {
        toItemEntities: (i: unknown[]) => Record<string, unknown>[];
      }
    ).toItemEntities(items);

  // `toSectionEntity` is private; reach it via a cast.
  const mapSection = (raw: unknown) =>
    (
      service as unknown as {
        toSectionEntity: (s: unknown, i: number) => Record<string, unknown>;
      }
    ).toSectionEntity(raw, 0);

  describe('applySubsidiaryVisibilityDefaults', () => {
    it('defaults absent flags to false on sections and items', () => {
      const textArea = item(ETemplateItemType.TEXT_AREA);
      const sections = [section([textArea])];

      applyDefaults(sections);

      expect(sections[0].visibleForSubsidiary).toBe(false);
      expect(textArea.visibleForSubsidiary).toBe(false);
    });

    it('preserves explicit flags on compatible elements and their sections', () => {
      const textArea = item(ETemplateItemType.TEXT_AREA, {
        visibleForSubsidiary: true,
      });
      const sections = [section([textArea], { visibleForSubsidiary: true })];

      applyDefaults(sections);

      expect(sections[0].visibleForSubsidiary).toBe(true);
      expect(textArea.visibleForSubsidiary).toBe(true);
    });

    it('forces the Work Programmes element and its owning section to true', () => {
      const workProgrammes = item(ETemplateItemType.WORK_PROGRAMMES, {
        required: true,
        visibleForSubsidiary: false,
      });
      const sections = [
        section([workProgrammes], { visibleForSubsidiary: false }),
      ];

      applyDefaults(sections);

      expect(workProgrammes.visibleForSubsidiary).toBe(true);
      expect(sections[0].visibleForSubsidiary).toBe(true);
    });

    it('does not force sections that hold no Work Programmes element', () => {
      const workProgrammes = item(ETemplateItemType.WORK_PROGRAMMES, {
        required: true,
      });
      const textArea = item(ETemplateItemType.TEXT_AREA);
      const sections = [
        section([workProgrammes]),
        section([textArea], { uid: 'section-2', order: 2 }),
      ];

      applyDefaults(sections);

      expect(sections[0].visibleForSubsidiary).toBe(true);
      expect(sections[1].visibleForSubsidiary).toBe(false);
    });

    it('tolerates a section without items', () => {
      const sections = [section([], {})];
      delete (sections[0] as { items?: unknown }).items;

      applyDefaults(sections);

      expect(sections[0].visibleForSubsidiary).toBe(false);
    });
  });

  describe('validateSubsidiaryVisibility', () => {
    it('rejects incompatible-visible with SUBSIDIARY_INCOMPATIBLE_ELEMENT_VISIBLE', () => {
      const budget = item(ETemplateItemType.BUDGET, {
        required: true,
        categories: [],
        visibleForSubsidiary: true,
      });
      const sections = [section([budget], { visibleForSubsidiary: false })];

      expect(() => validate(sections)).toThrow(
        new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_INCOMPATIBLE_ELEMENT_VISIBLE,
        ),
      );
    });

    it('rejects a visible section with only incompatible elements with SUBSIDIARY_SECTION_ONLY_INCOMPATIBLE_ELEMENTS', () => {
      const opPlanElements = item(ETemplateItemType.OP_PLAN_ELEMENTS, {
        required: true,
        visibleForSubsidiary: false,
      });
      const sections = [
        section([opPlanElements], { visibleForSubsidiary: true }),
      ];

      expect(() => validate(sections)).toThrow(
        new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_SECTION_ONLY_INCOMPATIBLE_ELEMENTS,
        ),
      );
    });

    it('rejects a visible section without a visible element with SUBSIDIARY_SECTION_REQUIRES_VISIBLE_ELEMENT', () => {
      const textArea = item(ETemplateItemType.TEXT_AREA, {
        visibleForSubsidiary: false,
      });
      const sections = [section([textArea], { visibleForSubsidiary: true })];

      expect(() => validate(sections)).toThrow(
        new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_SECTION_REQUIRES_VISIBLE_ELEMENT,
        ),
      );
    });

    it('routes an empty visible section to the at-least-one rule, not the only-incompatible one', () => {
      const sections = [section([], { visibleForSubsidiary: true })];

      expect(() => validate(sections)).toThrow(
        new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_SECTION_REQUIRES_VISIBLE_ELEMENT,
        ),
      );
    });

    it('prefers the incompatible-element rejection over the section-level rules', () => {
      // One section trips all three rules at once; 238 must win.
      const manpower = item(ETemplateItemType.MANPOWER_TABLE, {
        required: true,
        columns: [],
        visibleForSubsidiary: true,
      });
      const sections = [section([manpower], { visibleForSubsidiary: true })];

      expect(() => validate(sections)).toThrow(
        new BadRequestException(
          OP_PLAN_TEMPLATE_ERROR_VOCABULARY.SUBSIDIARY_INCOMPATIBLE_ELEMENT_VISIBLE,
        ),
      );
    });

    it('accepts a hidden section regardless of its element flags (stored faithfully)', () => {
      const textArea = item(ETemplateItemType.TEXT_AREA, {
        visibleForSubsidiary: true,
      });
      const sections = [section([textArea], { visibleForSubsidiary: false })];

      expect(() => validate(sections)).not.toThrow();
    });

    it('accepts a visible section with a visible compatible element', () => {
      const textArea = item(ETemplateItemType.TEXT_AREA, {
        visibleForSubsidiary: true,
      });
      const opPlanElements = item(ETemplateItemType.OP_PLAN_ELEMENTS, {
        uid: 'ope',
        order: 2,
        required: true,
        visibleForSubsidiary: false,
      });
      const sections = [
        section([textArea, opPlanElements], { visibleForSubsidiary: true }),
      ];

      expect(() => validate(sections)).not.toThrow();
    });

    it('accepts a Work Programmes section after defaults are applied', () => {
      // Client sends everything false/absent; the defaults step forces the
      // WP element + section visible, so the at-least-one rule must pass.
      const workProgrammes = item(ETemplateItemType.WORK_PROGRAMMES, {
        required: true,
        visibleForSubsidiary: false,
      });
      const sections = [
        section([workProgrammes], { visibleForSubsidiary: false }),
      ];

      applyDefaults(sections);

      expect(() => validate(sections)).not.toThrow();
    });
  });

  describe('read-model mapping', () => {
    it('maps incompatible items to visibleForSubsidiary=false regardless of the stored value', () => {
      const stored = [
        item(ETemplateItemType.BUDGET, {
          required: true,
          categories: [],
          visibleForSubsidiary: true,
        }),
        item(ETemplateItemType.MANPOWER_TABLE, {
          uid: 'mp',
          order: 2,
          required: true,
          columns: [],
          visibleForSubsidiary: true,
        }),
        item(ETemplateItemType.OP_PLAN_ELEMENTS, {
          uid: 'ope',
          order: 3,
          required: true,
          visibleForSubsidiary: true,
        }),
      ];

      const mapped = mapItems(stored);

      expect(mapped).toHaveLength(3);
      mapped.forEach((entity) => {
        expect(entity.visibleForSubsidiary).toBe(false);
      });
    });

    it('maps the Work Programmes element to visibleForSubsidiary=true regardless of the stored value', () => {
      const mapped = mapItems([
        item(ETemplateItemType.WORK_PROGRAMMES, {
          required: true,
          visibleForSubsidiary: false,
        }),
      ]);

      expect(mapped[0].visibleForSubsidiary).toBe(true);
    });

    it('maps absent item flags to false (docs predating the backfill)', () => {
      const mapped = mapItems([
        item(ETemplateItemType.SUBSECTION, { predefinedText: [] }),
        item(ETemplateItemType.TEXT_AREA, {
          uid: 'ta',
          order: 2,
          predefinedText: [],
        }),
      ]);

      expect(mapped[0].visibleForSubsidiary).toBe(false);
      expect(mapped[1].visibleForSubsidiary).toBe(false);
    });

    it('preserves stored flags on compatible items', () => {
      const mapped = mapItems([
        item(ETemplateItemType.TEXT_AREA, {
          predefinedText: [],
          visibleForSubsidiary: true,
        }),
      ]);

      expect(mapped[0].visibleForSubsidiary).toBe(true);
    });

    it('maps an absent section flag to false and a stored one faithfully', () => {
      expect(mapSection(section([])).visibleForSubsidiary).toBe(false);
      expect(
        mapSection(section([], { visibleForSubsidiary: true }))
          .visibleForSubsidiary,
      ).toBe(true);
    });
  });
});
