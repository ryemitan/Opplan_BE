'use strict';

/**
 * AOP-1234 CRUD Tiers — data layer.
 *
 * Creates the managed `tier` table (seeded with the 4 legacy tiers), the
 * `tier_organizational_level` junction (seeded with their org-level mapping),
 * and adds a nullable `assessment_level.tierId` FK. A separate follow-up
 * migration backfills that FK and sets it NOT NULL. No Mongo/DCR — historic OP
 * documents are untouched.
 *
 * Frozen string literals (not the live enum) so the migration keeps compiling
 * if the enum/labels change later. Table creation is forward-only (house
 * style — SequelizeMeta prevents double-apply); the `assessment_level.tierId`
 * addColumn is `describeTable`-guarded since it touches an existing table.
 */
const ORG_LEVELS = [
  'cluster',
  'division',
  'standalone_department',
  'reporting_department',
  'unit',
];

// Deterministic ids so the follow-up backfill can map assessment_level rows.
const TIER_SEED = [
  { id: 1, name: 'Tier 1' },
  { id: 2, name: 'Tier 2' },
  { id: 3, name: 'Tier 2.5' },
  { id: 4, name: 'Tier 3' },
];

const ORG_LEVEL_SEED = [
  { tierId: 1, orgLevel: 'cluster' },
  { tierId: 2, orgLevel: 'division' },
  { tierId: 2, orgLevel: 'standalone_department' },
  { tierId: 3, orgLevel: 'reporting_department' },
  { tierId: 4, orgLevel: 'unit' },
];

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // ── tier ──────────────────────────────────────────────────────────────
    await queryInterface.createTable('tier', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      name: { type: Sequelize.STRING, allowNull: false },
      isRetired: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });

    // Case-insensitive uniqueness (Option A: unique across all tiers).
    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "tier_name_lower_unique" ON "tier" (LOWER("name"));',
    );

    const now = new Date();
    await queryInterface.bulkInsert(
      'tier',
      TIER_SEED.map((t) => ({
        id: t.id,
        name: t.name,
        isRetired: false,
        createdAt: now,
        updatedAt: now,
      })),
    );

    // Advance the serial past the explicitly-seeded ids so runtime creates
    // (Create Tier) don't collide.
    await queryInterface.sequelize.query(
      `SELECT setval(pg_get_serial_sequence('tier', 'id'), (SELECT MAX(id) FROM "tier"));`,
    );

    // ── tier_organizational_level ────────────────────────────────────────
    await queryInterface.createTable('tier_organizational_level', {
      tierId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        references: { model: 'tier', key: 'id' },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      orgLevel: {
        type: Sequelize.ENUM(...ORG_LEVELS),
        allowNull: false,
        primaryKey: true,
      },
    });

    await queryInterface.bulkInsert(
      'tier_organizational_level',
      ORG_LEVEL_SEED,
    );

    // ── assessment_level.tierId (nullable; backfilled + NOT NULL next) ────
    const assessmentColumns =
      await queryInterface.describeTable('assessment_level');
    if (!assessmentColumns.tierId) {
      await queryInterface.addColumn('assessment_level', 'tierId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'tier', key: 'id' },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      });
    }
  },

  down: async (queryInterface) => {
    const assessmentColumns =
      await queryInterface.describeTable('assessment_level');
    if (assessmentColumns.tierId) {
      await queryInterface.removeColumn('assessment_level', 'tierId');
    }

    await queryInterface.dropTable('tier_organizational_level');
    // dropTable leaves the ENUM type behind — remove it so a re-run of up() works.
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_tier_organizational_level_orgLevel";',
    );
    await queryInterface.dropTable('tier');
  },
};
