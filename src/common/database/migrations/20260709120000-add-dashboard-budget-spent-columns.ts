/**
 * AOP-1421 — Planned vs Actual Budget custom report (BI).
 *
 * Adds the columns the Superset dataset needs to join planned budget (OP Plan)
 * with actual budget spent (Progress Reporting) and to roll actuals up the
 * activity hierarchy:
 *   - dashboard_data.step_id      — the step's work-entity id (per-step identity).
 *   - dashboard_data.budget_spent — actual budget spent on the step (0 when the
 *                                   step is not completed or the field is empty).
 *   - dashboard_items_data.parent_object_id — the immediate parent object's id
 *                                   (null for top-level objects) for roll-up.
 *
 * Additive + idempotent (IF [NOT] EXISTS), nullable — safe to re-run.
 */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_data ADD COLUMN IF NOT EXISTS step_id int4 NULL;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_data ADD COLUMN IF NOT EXISTS budget_spent numeric NULL;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_items_data ADD COLUMN IF NOT EXISTS parent_object_id int4 NULL;',
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_data DROP COLUMN IF EXISTS step_id;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_data DROP COLUMN IF EXISTS budget_spent;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_items_data DROP COLUMN IF EXISTS parent_object_id;',
    );
  },
};
