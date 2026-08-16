import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';

/** A plan section, as `.lean()` hands it back. */
type PlanSection = {
  entities?: unknown;
  manpower?: unknown;
  manpowerTable?: unknown;
  objectviesActivitiesHierarchy?: unknown;
  requiredParts?: unknown;
};

const isEmptyArray = (value: unknown): boolean =>
  Array.isArray(value) && value.length === 0;

const isPopulatedArray = (value: unknown): boolean =>
  Array.isArray(value) && value.length > 0;

const declaresPart = (section: PlanSection, part: ETemplateItemType): boolean =>
  Array.isArray(section?.requiredParts) &&
  (section.requiredParts as unknown[]).includes(part);

/**
 * Resolves which section owns a part, most reliable signal first: the section
 * that actually holds rows, then the section the template stamped as holding
 * the element. Returns `null` when neither answers — an untouched plan is
 * better than a guessed one.
 */
const findOwnerKey = (
  sections: Array<[string, PlanSection]>,
  field: keyof PlanSection,
  declaredBy: ETemplateItemType,
  marker?: keyof PlanSection,
): string | null => {
  const populated = sections.find(([, s]) => isPopulatedArray(s?.[field]));
  if (populated) {
    return populated[0];
  }
  if (marker) {
    const marked = sections.find(([, s]) => s?.[marker] != null);
    if (marked) {
      return marked[0];
    }
  }
  const declared = sections.find(([, s]) => declaresPart(s, declaredBy));
  return declared ? declared[0] : null;
};

/**
 * The `$set` map repairing one plan's sections, keyed by mongo path. Empty when
 * the document is already correct. Pure, so the decision table it encodes — the
 * whole risk of this migration — is unit-testable.
 */
export const buildSectionArrayRepairs = (
  sectionsInput: Record<string, PlanSection> | undefined | null,
): Record<string, null> => {
  const sections = Object.entries(sectionsInput ?? {}).filter(
    ([, section]) => section != null,
  );
  const repairs: Record<string, null> = {};
  if (!sections.length) {
    return repairs;
  }

  const entitiesOwner = findOwnerKey(
    sections,
    'entities',
    ETemplateItemType.OP_PLAN_ELEMENTS,
  );
  const manpowerOwner = findOwnerKey(
    sections,
    'manpower',
    ETemplateItemType.MANPOWER_TABLE,
    'manpowerTable',
  );

  for (const [key, section] of sections) {
    if (
      entitiesOwner &&
      key !== entitiesOwner &&
      isEmptyArray(section.entities)
    ) {
      repairs[`sections.${key}.entities`] = null;
    }
    if (
      manpowerOwner &&
      key !== manpowerOwner &&
      isEmptyArray(section.manpower)
    ) {
      repairs[`sections.${key}.manpower`] = null;
    }

    // The stale hierarchy the wrong-section publish left behind.
    const hierarchy = section.objectviesActivitiesHierarchy;
    const isStale = entitiesOwner
      ? key !== entitiesOwner && hierarchy != null
      : isEmptyArray(hierarchy);
    if (isStale) {
      repairs[`sections.${key}.objectviesActivitiesHierarchy`] = null;
    }
  }

  return repairs;
};

/**
 * Repairs the section arrays Mongoose fabricated.
 *
 * Background: `Section.entities` and `Section.manpower` were declared without
 * `default: null`, so Mongoose auto-initialized both to `[]` on EVERY section of
 * every document it saved. The presence-based resolvers in
 * `section-access.util.ts` answer "which section holds this part?" with
 * `Array.isArray(...)` and take the first match, so on a template plan (opaque
 * section keys, no explicit nulls from the legacy prefill) they resolved the
 * FIRST section — typically Overview — instead of the one holding the part.
 *
 * The consequences on the publish path were real: `createAndAddStepsToOp`
 * walked an empty array, so no `work_entity_step` rows were minted and STEP
 * nodes never got their `item.id`; `upsertObjectivesActivitiesHierarchy` built
 * the hierarchy from nothing and stamped it onto the wrong section, which then
 * poisoned `getObjectivesHierarchySection` (also first-match) and emptied the
 * PG objective junction on every publish.
 *
 * The schema now carries `default: null` on both fields, matching
 * `workPrograms` / `objectives` / `objectviesActivitiesHierarchy`, which have
 * always had it. That fixes documents written from now on; this DCR fixes the
 * ones already stored:
 *
 *  - `entities` / `manpower`: every section holding an EMPTY array that is not
 *    the owner is set to `null`. The owner is the section with rows, else (for
 *    manpower) the one carrying the template's `manpowerTable`, else the one
 *    whose `requiredParts` names the element. A populated array is never
 *    touched, so no user content moves or disappears;
 *  - `objectviesActivitiesHierarchy`: cleared from every section that is not the
 *    entities owner, removing the stale copy the buggy publish wrote. When the
 *    owner cannot be resolved only empty hierarchies are cleared — an empty one
 *    carries no information, so dropping it is lossless.
 *
 * Runs over OperationPlan **and** OperationPlanCopy: publishing a copy
 * overwrites the main document's sections, so a copy left unrepaired would undo
 * the fix on publish. OperationalPlanVersion snapshots are skipped — they are
 * read-only history of what was published, matching the precedent set by
 * `20260813-backfill-section-tables`.
 *
 * Idempotent: a re-run finds no empty non-owner arrays left to null.
 */
export const DCR_20260816_NULL_SPURIOUS_SECTION_ARRAYS = {
  key: '20260816-NULL-SPURIOUS-SECTION-ARRAYS',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260816-NULL-SPURIOUS-SECTION-ARRAYS');

      const collections = [
        { repo: app.get(OperationPlanRepository), type: 'operationPlans' },
        {
          repo: app.get(OperationPlanCopyRepository),
          type: 'operationPlanCopies',
        },
      ] as const;

      const failures: Array<{ id: string; type: string; error: string }> = [];

      for (const { repo, type } of collections) {
        const model = (repo as unknown as { model: Model<unknown> }).model;
        let processed = 0;
        let modified = 0;
        let fieldsCleared = 0;

        const cursor = model.find({}).lean().cursor();

        for await (const doc of cursor) {
          processed += 1;
          const plan = doc as { _id: unknown; sections?: unknown };

          try {
            const unset = buildSectionArrayRepairs(
              plan.sections as Record<string, PlanSection>,
            );

            const cleared = Object.keys(unset).length;
            if (!cleared) {
              continue;
            }

            await model.updateOne({ _id: plan._id }, { $set: unset });
            modified += 1;
            fieldsCleared += cleared;
          } catch (error) {
            failures.push({
              id: String(plan._id),
              type,
              error: (error as Error).message,
            });
          }
        }

        logger.log(
          'DCR',
          `20260816-NULL-SPURIOUS-SECTION-ARRAYS [${type}]: processed ${processed}, ` +
            `modified ${modified}, fields nulled ${fieldsCleared}`,
        );
      }

      if (failures.length) {
        logger.error(
          'DCR',
          `20260816-NULL-SPURIOUS-SECTION-ARRAYS: ${failures.length} document(s) failed: ` +
            JSON.stringify(failures.slice(0, 20)),
        );
      }

      logger.log('DCR', 'Finished DCR: 20260816-NULL-SPURIOUS-SECTION-ARRAYS');
    } catch (error) {
      logger.error(
        'DCR',
        `20260816-NULL-SPURIOUS-SECTION-ARRAYS failed: ${(error as Error).message}`,
      );
      throw error;
    }
  },
};
