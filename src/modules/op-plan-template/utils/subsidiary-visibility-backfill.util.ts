import {
  ETemplateItemType,
  SUBSIDIARY_COMPATIBLE_ITEM_TYPES,
} from '@modules/op-plan-template/enums/template-item-type.enum';

export type SubsidiaryVisibilityBackfillResult = {
  changed: boolean;
  fieldsUpdated: number;
};

type LooseRecord = Record<string, unknown>;

/**
 * AOP-6736 backfill: stamp the `visibleForSubsidiary` flag on every section
 * and every element of a template's loose `sections` blob so documents that
 * predate the flag carry an explicit, invariant-correct value.
 *
 * Rules (identical to the save-time defaults + validation, applied to stored
 * data rather than a request):
 *  - the Work Programmes element is forced `true`, and any section containing
 *    it is forced `true` (Subsidiaries always have access to Work Programmes);
 *  - the incompatible elements (OP Plan Elements, Manpower Table, Budget) are
 *    forced `false` regardless of any stored value — a value the read model
 *    masks today but a future raw-document reader (template->OP
 *    materialization) would otherwise leak;
 *  - any other absent flag defaults to `false`; explicit flags already present
 *    on compatible elements/sections are preserved.
 *
 * Mutates `sections` in place and reports how many flag fields it wrote, so a
 * DCR can persist only the documents that actually changed. Idempotent: a
 * second run over an already-stamped blob writes nothing and reports
 * `changed: false`.
 */
export const applySubsidiaryVisibilityBackfill = (
  sections: unknown,
): SubsidiaryVisibilityBackfillResult => {
  if (!Array.isArray(sections)) {
    return { changed: false, fieldsUpdated: 0 };
  }

  let fieldsUpdated = 0;

  const setFlag = (target: LooseRecord, value: boolean): void => {
    if (target.visibleForSubsidiary !== value) {
      target.visibleForSubsidiary = value;
      fieldsUpdated += 1;
    }
  };

  for (const rawSection of sections) {
    if (!isLooseRecord(rawSection)) {
      continue;
    }

    const items = Array.isArray(rawSection.items)
      ? (rawSection.items as unknown[])
      : [];

    let containsWorkProgrammes = false;

    for (const rawItem of items) {
      if (!isLooseRecord(rawItem)) {
        continue;
      }
      const type = rawItem.type as ETemplateItemType;

      if (type === ETemplateItemType.WORK_PROGRAMMES) {
        setFlag(rawItem, true);
        containsWorkProgrammes = true;
      } else if (!SUBSIDIARY_COMPATIBLE_ITEM_TYPES.has(type)) {
        // Incompatible element — always hidden, even over a stored `true`.
        setFlag(rawItem, false);
      } else {
        setFlag(rawItem, (rawItem.visibleForSubsidiary as boolean) ?? false);
      }
    }

    if (containsWorkProgrammes) {
      setFlag(rawSection, true);
    } else {
      setFlag(
        rawSection,
        (rawSection.visibleForSubsidiary as boolean) ?? false,
      );
    }
  }

  return { changed: fieldsUpdated > 0, fieldsUpdated };
};

const isLooseRecord = (value: unknown): value is LooseRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
