'use strict';

/**
 * AOP-6963 — BI rollup `tier_id` migration (backfill).
 *
 * Deterministically sets `tier_id` from the existing tier booleans on every
 * rollup table, using the frozen legacy map (legacy tiers are locked and seeded
 * 1:1 — see `20260810120000-add-tier-tables`):
 *   tier_1 → 1 (Tier 1) · tier_2 → 2 (Tier 2) · tier_25 → 3 (Tier 2.5) · tier_3 → 4 (Tier 3)
 *
 * Idempotent: only fills rows where `tier_id` is still NULL, so re-running never
 * clobbers a value already written by the Phase 2 sync path. A row with no tier
 * boolean set stays NULL (no tier — unchanged behaviour). Rollups are
 * truncate-and-reload on OP lifecycle, so this only bridges legacy parity until
 * the next publish repopulates `tier_id` directly.
 */
const ROLLUP_TABLES_BACKFILL_TIER_ID = [
  'dashboard_data',
  'dashboard_items_data',
  'ex_top_info',
  'ex_items_data',
  'ex_general_metrics',
  'hd_external_activities',
  'hd_items_data',
  'hd_other_activities',
  'hd_table_info',
  'hd_top_info',
  'hd_total_activities',
  'md_external_activities',
  'md_items_data',
  'md_other_activities',
  'md_table_info',
  'md_top_info',
  'md_total_activities',
  'stu_external_activities',
  'stu_internal_activities',
  'stu_table_info',
  'stu_user_activities',
];

module.exports = {
  up: async (queryInterface) => {
    for (const table of ROLLUP_TABLES_BACKFILL_TIER_ID) {
      await queryInterface.sequelize.query(
        `UPDATE "${table}"
            SET "tier_id" = CASE
              WHEN "tier_1" THEN 1
              WHEN "tier_2" THEN 2
              WHEN "tier_25" THEN 3
              WHEN "tier_3" THEN 4
              ELSE "tier_id"
            END
          WHERE "tier_id" IS NULL;`,
      );
    }
  },

  down: async (queryInterface) => {
    for (const table of ROLLUP_TABLES_BACKFILL_TIER_ID) {
      await queryInterface.sequelize.query(
        `UPDATE "${table}" SET "tier_id" = NULL;`,
      );
    }
  },
};
