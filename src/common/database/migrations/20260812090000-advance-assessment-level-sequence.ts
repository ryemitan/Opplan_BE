'use strict';

/**
 * AOP-1234 CRUD Tiers — fast-forward the `assessment_level` identity sequence.
 *
 * `assessment_level.id` is a SERIAL, but the 2024 seed
 * (`20240813112027-seed-assessment-level`) `bulkInsert`ed explicit ids 1-7,
 * which does NOT advance the underlying sequence — `nextval` still returns 1.
 *
 * Phase 5's Create Tier is the first path that INSERTs `assessment_level` rows
 * at runtime (a new tier's op/objective children) and lets the DB assign the
 * id. Without this, the first runtime insert collides with the seeded row id 1
 * (duplicate primary key) and Create Tier fails in every environment. This
 * mirrors what the `tier` table's own migration already does
 * (`20260810120000-add-tier-tables` advances `tier`'s sequence after seeding).
 *
 * Idempotent: `setval` to the current `MAX(id)` is safe to re-run.
 */
module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(
      `SELECT setval(pg_get_serial_sequence('assessment_level', 'id'), (SELECT MAX(id) FROM "assessment_level"));`,
    );
  },

  // No safe reversal: lowering a live identity sequence risks reissuing ids that
  // are already in use by rows created after this ran. Intentionally a no-op.
  down: async () => {},
};
