import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { buildDefaultTemplateStructure } from '@modules/op-plan-template/utils/default-template-structure.util';
import { WorkProgramService } from '@modules/work-program/work-program.service';

const STANDARD_TEMPLATE_NAME = 'Standard Template';

/**
 * Subsection Name and Text Area carry no domain meaning — a hand-made
 * placeholder section can hold them — so their presence is not evidence that
 * the default structure was ever applied. Only the domain elements (Budget,
 * Manpower, Work Programmes, ...) count.
 */
const GENERIC_ITEM_TYPES: ReadonlySet<string> = new Set<string>([
  ETemplateItemType.SUBSECTION,
  ETemplateItemType.TEXT_AREA,
]);

/**
 * AOP-6913 bugfix — restore the default structure on a Standard Template that
 * lost it.
 *
 * Background: seeding the Standard Template is split across two DCRs that
 * shipped five weeks apart. `20260615` creates it empty; `20260720` backfills
 * the canonical structure — but only when `sections` is empty, otherwise it
 * logs "already populated, skipping". During those five weeks the empty
 * template was live and editable while the builder was under QA, so a single
 * `createSection` call was enough to make `20260720` skip the backfill for
 * good (the runner records the key, so it never retries). The result on TEST is
 * one hand-added empty section and no default structure.
 *
 * This DCR replaces the "is it non-empty" guard with a "was the default
 * structure ever applied" one, keyed on the canonical **domain** element types
 * (Budget, Manpower, Work Programmes, OP Plan Elements, Key Processes, Risks &
 * Mitigants) derived from {@link buildDefaultTemplateStructure} itself, so the
 * criterion tracks the default structure as it evolves:
 *
 *  - all present  → the structure is intact, nothing is touched;
 *  - none present → never backfilled, `sections` + `opPlanTitleFormat` are
 *    rewritten from the builder;
 *  - some present → ambiguous: the template holds real content that a headless
 *    overwrite would destroy (an admin may legitimately have removed an optional
 *    element). Left untouched and logged as an error for manual review.
 *
 * Idempotent by inspection: a no-op on a healthy environment and on every
 * re-run. Skips a Published Standard Template — it claims a planning year and
 * drives OP creation, so rewriting its structure headlessly needs a deliberate
 * decision rather than a migration.
 *
 * Safe by construction on the read side: OP creation resolves its template only
 * via `findPublishedByYear`, so the Unpublished, year-less Standard Template is
 * never the source of an OP document — restamping its section/item uids orphans
 * no OP content.
 */
export const DCR_20260810_RESTORE_STANDARD_TEMPLATE_STRUCTURE = {
  key: '20260810-RESTORE-STANDARD-TEMPLATE-STRUCTURE',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log(
        'DCR',
        'Running DCR: 20260810-RESTORE-STANDARD-TEMPLATE-STRUCTURE',
      );

      const repo = app.get(OpPlanTemplateRepository);
      const template = await repo.findByName(STANDARD_TEMPLATE_NAME);

      if (!template) {
        logger.log(
          'DCR',
          `${STANDARD_TEMPLATE_NAME} not found, nothing to restore.`,
        );
        return;
      }

      if (template.status === EOpPlanTemplateStatus.PUBLISHED) {
        logger.log(
          'DCR',
          `${STANDARD_TEMPLATE_NAME} is Published — skipping the structure restore.`,
        );
        return;
      }

      // Pillar names for the Work Programmes element (AOP-7079).
      const workProgrammeNames = (
        await app.get(WorkProgramService).findMany()
      ).map(({ name }) => name);
      const structure = buildDefaultTemplateStructure(workProgrammeNames);
      const expected = domainItemTypes(structure.sections);
      const stored = collectItemTypes(template.sections);
      const present = expected.filter((type) => stored.has(type));

      if (present.length === expected.length) {
        logger.log(
          'DCR',
          `${STANDARD_TEMPLATE_NAME} carries the full default structure, skipping.`,
        );
        return;
      }

      if (present.length > 0) {
        // Partially populated: either an admin removed optional elements from an
        // otherwise-migrated template, or someone hand-built part of the
        // structure. Overwriting would silently destroy real content, so this
        // needs a human decision.
        logger.error(
          'DCR',
          `${STANDARD_TEMPLATE_NAME} structure is incomplete but not empty ` +
            `(present: ${present.join(', ')}; missing: ${expected
              .filter((type) => !present.includes(type))
              .join(', ')}). Left untouched — needs manual review.`,
        );
        return;
      }

      await repo.updateById(template.id, {
        opPlanTitleFormat: structure.opPlanTitleFormat,
        sections: structure.sections as unknown as Record<string, unknown>[],
      });

      logger.log(
        'DCR',
        `Restored the ${STANDARD_TEMPLATE_NAME} default structure ` +
          `(${structure.sections.length} sections) — it carried none of the ` +
          `canonical elements: ${expected.join(', ')}.`,
      );

      logger.log(
        'DCR',
        '20260810-RESTORE-STANDARD-TEMPLATE-STRUCTURE completed.',
      );
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260810-RESTORE-STANDARD-TEMPLATE-STRUCTURE',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/** Every `item.type` present across a set of loosely-typed stored sections. */
function collectItemTypes(sections: unknown): Set<string> {
  const types = new Set<string>();

  for (const section of Array.isArray(sections) ? sections : []) {
    const items = (section as { items?: unknown }).items;
    for (const item of Array.isArray(items) ? items : []) {
      const type = (item as { type?: unknown }).type;
      if (typeof type === 'string') {
        types.add(type);
      }
    }
  }

  return types;
}

/**
 * The canonical domain element types, derived from the freshly built default
 * structure with the generic content types dropped — the fingerprint of "the
 * default structure was applied here".
 */
function domainItemTypes(
  defaultSections: { items: { type: string }[] }[],
): string[] {
  return [...collectItemTypes(defaultSections)].filter(
    (type) => !GENERIC_ITEM_TYPES.has(type),
  );
}
