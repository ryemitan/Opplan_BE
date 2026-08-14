'use strict';

/**
 * AOP-1234 CRUD Tiers — backfill `assessment_level.tierId`.
 *
 * Links the 7 seeded assessment_level rows to their parent tier by the known
 * id map, then sets the column NOT NULL. Separate from the DDL migration so
 * the schema change and the data change are independently reversible.
 *
 *   op   ids: 1 -> Tier 1, 2 -> Tier 2, 3 -> Tier 2.5, 4 -> Tier 3
 *   obj  ids: 5 -> Tier 1, 6 -> Tier 2, 7 -> Tier 2.5
 *
 * Idempotent: the UPDATEs are keyed by id (safe to re-run), and the NOT NULL
 * step is skipped when already applied. Fails loudly rather than leaving a
 * NULL if any row is unmapped.
 */
module.exports = {
  up: async (queryInterface) => {
    const columns = await queryInterface.describeTable('assessment_level');
    if (!columns.tierId) {
      throw new Error(
        'assessment_level.tierId is missing — run 20260810120000-add-tier-tables first.',
      );
    }

    // Already backfilled + locked (re-run) → nothing to do.
    if (columns.tierId.allowNull === false) {
      return;
    }

    await queryInterface.sequelize.query(
      'UPDATE "assessment_level" SET "tierId" = 1 WHERE "id" IN (1, 5);',
    );
    await queryInterface.sequelize.query(
      'UPDATE "assessment_level" SET "tierId" = 2 WHERE "id" IN (2, 6);',
    );
    await queryInterface.sequelize.query(
      'UPDATE "assessment_level" SET "tierId" = 3 WHERE "id" IN (3, 7);',
    );
    await queryInterface.sequelize.query(
      'UPDATE "assessment_level" SET "tierId" = 4 WHERE "id" = 4;',
    );

    // Intentional: the id-map above assumes exactly the 7 seeded assessment_level
    // rows (ids 1-7). If an environment has drifted, we abort here rather than
    // set NOT NULL over a NULL — do NOT "fix" this by dropping the guard.
    const [unmapped] = await queryInterface.sequelize.query(
      'SELECT COUNT(*)::int AS count FROM "assessment_level" WHERE "tierId" IS NULL;',
    );
    if (unmapped[0].count > 0) {
      throw new Error(
        `Backfill incomplete: ${unmapped[0].count} assessment_level row(s) have no tier — aborting before NOT NULL.`,
      );
    }

    await queryInterface.sequelize.query(
      'ALTER TABLE "assessment_level" ALTER COLUMN "tierId" SET NOT NULL;',
    );
  },

  down: async (queryInterface) => {
    const columns = await queryInterface.describeTable('assessment_level');
    if (!columns.tierId) {
      return;
    }
    await queryInterface.sequelize.query(
      'ALTER TABLE "assessment_level" ALTER COLUMN "tierId" DROP NOT NULL;',
    );
    await queryInterface.sequelize.query(
      'UPDATE "assessment_level" SET "tierId" = NULL;',
    );
  },
};
