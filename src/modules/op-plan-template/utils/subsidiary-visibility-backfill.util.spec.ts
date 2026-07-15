import { applySubsidiaryVisibilityBackfill } from './subsidiary-visibility-backfill.util';
import { ETemplateItemType } from '../enums/template-item-type.enum';

/**
 * Unit tests for the AOP-6736 backfill util. It stamps `visibleForSubsidiary`
 * on stored template sections/items with the same invariants the save path
 * enforces: Work Programmes (element + owning section) forced true,
 * incompatible elements forced false regardless of a stored value, everything
 * else defaulted to false with explicit compatible flags preserved. The util
 * is pure and idempotent; the DCR that drives it over the `op_plan_template`
 * collection is untested by convention (no DCR carries a spec) — its logic
 * lives here.
 */
describe('applySubsidiaryVisibilityBackfill', () => {
  const item = (
    type: ETemplateItemType,
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    uid: `item-${type}`,
    type,
    order: 1,
    ...overrides,
  });

  const section = (
    items: unknown[],
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> => ({
    uid: 'section-1',
    titleFormat: [],
    order: 1,
    items,
    ...overrides,
  });

  it('stamps the Work Programmes section and element visible', () => {
    const wp = item(ETemplateItemType.WORK_PROGRAMMES, { required: true });
    const sections = [section([wp])];

    const result = applySubsidiaryVisibilityBackfill(sections);

    expect(wp.visibleForSubsidiary).toBe(true);
    expect(sections[0].visibleForSubsidiary).toBe(true);
    expect(result.changed).toBe(true);
    expect(result.fieldsUpdated).toBe(2);
  });

  it('forces incompatible elements to false regardless of the stored value', () => {
    const budget = item(ETemplateItemType.BUDGET, {
      required: true,
      visibleForSubsidiary: true,
    });
    const manpower = item(ETemplateItemType.MANPOWER_TABLE, {
      uid: 'mp',
      order: 2,
      required: true,
      visibleForSubsidiary: true,
    });
    const opPlanElements = item(ETemplateItemType.OP_PLAN_ELEMENTS, {
      uid: 'ope',
      order: 3,
      required: true,
      visibleForSubsidiary: true,
    });
    const sections = [
      section([budget, manpower, opPlanElements], {
        visibleForSubsidiary: true,
      }),
    ];

    applySubsidiaryVisibilityBackfill(sections);

    expect(budget.visibleForSubsidiary).toBe(false);
    expect(manpower.visibleForSubsidiary).toBe(false);
    expect(opPlanElements.visibleForSubsidiary).toBe(false);
  });

  it('defaults absent flags on compatible elements and sections to false', () => {
    const textArea = item(ETemplateItemType.TEXT_AREA);
    const sections = [section([textArea])];

    applySubsidiaryVisibilityBackfill(sections);

    expect(textArea.visibleForSubsidiary).toBe(false);
    expect(sections[0].visibleForSubsidiary).toBe(false);
  });

  it('preserves explicit flags already present on compatible elements', () => {
    const textArea = item(ETemplateItemType.TEXT_AREA, {
      visibleForSubsidiary: true,
    });
    const table = item(ETemplateItemType.TABLE, {
      uid: 'tbl',
      order: 2,
      columns: [],
      visibleForSubsidiary: false,
    });
    const sections = [
      section([textArea, table], { visibleForSubsidiary: true }),
    ];

    const result = applySubsidiaryVisibilityBackfill(sections);

    expect(textArea.visibleForSubsidiary).toBe(true);
    expect(table.visibleForSubsidiary).toBe(false);
    expect(sections[0].visibleForSubsidiary).toBe(true);
    expect(result.changed).toBe(false);
    expect(result.fieldsUpdated).toBe(0);
  });

  it('is a no-op on already-stamped sections', () => {
    const wp = item(ETemplateItemType.WORK_PROGRAMMES, {
      required: true,
      visibleForSubsidiary: true,
    });
    const textArea = item(ETemplateItemType.TEXT_AREA, {
      uid: 'ta',
      order: 2,
      visibleForSubsidiary: false,
    });
    const sections = [section([wp, textArea], { visibleForSubsidiary: true })];

    const result = applySubsidiaryVisibilityBackfill(sections);

    expect(result.changed).toBe(false);
    expect(result.fieldsUpdated).toBe(0);
  });

  it('re-forces a Work Programmes element that was stored hidden', () => {
    // A malformed/legacy doc where WP was somehow stored false must be healed.
    const wp = item(ETemplateItemType.WORK_PROGRAMMES, {
      required: true,
      visibleForSubsidiary: false,
    });
    const sections = [section([wp], { visibleForSubsidiary: false })];

    const result = applySubsidiaryVisibilityBackfill(sections);

    expect(wp.visibleForSubsidiary).toBe(true);
    expect(sections[0].visibleForSubsidiary).toBe(true);
    expect(result.fieldsUpdated).toBe(2);
  });

  it('returns a no-op for a non-array sections value', () => {
    expect(applySubsidiaryVisibilityBackfill(undefined)).toEqual({
      changed: false,
      fieldsUpdated: 0,
    });
    expect(applySubsidiaryVisibilityBackfill(null)).toEqual({
      changed: false,
      fieldsUpdated: 0,
    });
  });

  it('tolerates a section without items', () => {
    const raw = section([]);
    delete (raw as { items?: unknown }).items;
    const sections = [raw];

    const result = applySubsidiaryVisibilityBackfill(sections);

    expect(sections[0].visibleForSubsidiary).toBe(false);
    expect(result.fieldsUpdated).toBe(1);
  });
});
