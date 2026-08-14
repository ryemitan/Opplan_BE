'use strict';

/**
 * AOP-6963 — BI rollup `tier_id` migration (DDL).
 *
 * Adds a nullable `tier_id` INTEGER to every BI rollup table that currently
 * encodes the tier as four booleans (`tier_1/tier_2/tier_25/tier_3`). This is
 * the dual-write groundwork: the booleans are left untouched and still authored
 * by the sync path — `tier_id` is added alongside them and backfilled by the
 * follow-up migration, so the live Superset dashboards keep reading the booleans
 * until BI cuts over (AOP-6302). The boolean DROP is a separate later ticket.
 *
 * Plain nullable INTEGER, no FK — mirrors the existing id-keyed precedent
 * (`dashboard_objective_data` stores a raw tier id without a constraint) and
 * avoids TRUNCATE/FK ordering friction on the truncate-and-reload rebuild path.
 *
 * `describeTable`-guarded per table so both up and down are idempotent.
 */
const ROLLUP_TABLES_ADD_TIER_ID = [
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
  up: async (queryInterface, Sequelize) => {
    for (const table of ROLLUP_TABLES_ADD_TIER_ID) {
      const columns = await queryInterface.describeTable(table);
      if (!columns.tier_id) {
        await queryInterface.addColumn(table, 'tier_id', {
          type: Sequelize.INTEGER,
          allowNull: true,
        });
      }
    }
  },

  down: async (queryInterface) => {
    for (const table of ROLLUP_TABLES_ADD_TIER_ID) {
      const columns = await queryInterface.describeTable(table);
      if (columns.tier_id) {
        await queryInterface.removeColumn(table, 'tier_id');
      }
    }
  },
};
