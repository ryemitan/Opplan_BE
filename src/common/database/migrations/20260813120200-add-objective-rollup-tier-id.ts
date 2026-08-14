'use strict';

/**
 * AOP-6963 — objective-rollup `tier_id` unification (Phase 3).
 *
 * `dashboard_objective_data.main_objective_tier` / `child_objective_tier` store
 * the objective's **objective-type `assessment_level.id`** (5/6/7 …), whereas
 * the OP-side rollups now key on **`tier.id`** (Phase 2). To let BI compare /
 * join OP-report and objective-report tiers on one key, add resolved
 * `*_tier_id` columns (the managed `tier.id`) alongside the existing ones.
 *
 * Additive dual-write — the original `*_tier` columns are untouched (current
 * Custom-Report consumers keep working); dropping them is a follow-up gated on
 * the BI (AOP-6302) cutover. Backfilled deterministically via the FK hop
 * `assessment_level.id → assessment_level.tierId`. Plain nullable INTEGER, no FK
 * (mirrors the OP-side rollup precedent; the table is truncate-and-reload).
 */
const TABLE = 'dashboard_objective_data';
const NEW_COLUMNS = ['main_objective_tier_id', 'child_objective_tier_id'];
const SOURCE_BY_TARGET = {
  main_objective_tier_id: 'main_objective_tier',
  child_objective_tier_id: 'child_objective_tier',
};

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const columns = await queryInterface.describeTable(TABLE);
    for (const column of NEW_COLUMNS) {
      if (!columns[column]) {
        await queryInterface.addColumn(TABLE, column, {
          type: Sequelize.INTEGER,
          allowNull: true,
        });
      }
    }

    // Backfill the managed tier id from the objective assessment_level FK hop.
    for (const [target, source] of Object.entries(SOURCE_BY_TARGET)) {
      await queryInterface.sequelize.query(
        `UPDATE "${TABLE}" d
            SET "${target}" = al."tierId"
           FROM "assessment_level" al
          WHERE al."id" = d."${source}"
            AND d."${target}" IS NULL;`,
      );
    }
  },

  down: async (queryInterface) => {
    const columns = await queryInterface.describeTable(TABLE);
    for (const column of NEW_COLUMNS) {
      if (columns[column]) {
        await queryInterface.removeColumn(TABLE, column);
      }
    }
  },
};
