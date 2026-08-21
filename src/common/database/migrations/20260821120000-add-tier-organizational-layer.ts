'use strict';

/**
 * AOP-6914 Create Tiers — collapse a tier's organizational-level *set* into a
 * single organizational *layer*.
 *
 * Replaces the `tier_organizational_level` junction (a set of the 5-valued
 * `enum_tier_organizational_level_orgLevel`) with a scalar
 * `tier.organizationalLayer` over a new 4-valued enum. The four layers are
 * exactly the four combinations the junction was ever allowed to hold, so the
 * mapping is total and lossless in the forward direction:
 *
 *   {cluster}                              -> executive_enterprise
 *   {division} | {standalone_department}   -> function_reporting_to_executive
 *   {division, standalone_department}      -> function_reporting_to_executive
 *   {reporting_department}                 -> function_reporting_to_l1
 *   {unit}                                 -> individual_contributor
 *
 * Frozen string literals (not the live enums) so the migration keeps compiling
 * if the enum/labels change later. Guarded with `describeTable` so a re-run is
 * a no-op.
 *
 * `down` is lossy in one narrow way and deliberately so: `function_reporting_to_
 * executive` restores as `{division, standalone_department}` — the widest set
 * that maps forward to the same layer — because the original split between
 * `{division}`, `{standalone_department}` and both is not recoverable from a
 * single scalar. Nothing reads that distinction (both org levels shared one
 * objective rung), so the round trip is behaviour-preserving even where it is
 * not byte-identical.
 */
const ORG_LAYERS = [
  'executive_enterprise',
  'function_reporting_to_executive',
  'function_reporting_to_l1',
  'individual_contributor',
];

const LAYER_ENUM = 'enum_tier_organizationalLayer';

/** Forward mapping, applied as one UPDATE per layer over the junction rows. */
const LAYER_BY_ORG_LEVEL = [
  { layer: 'executive_enterprise', orgLevels: ['cluster'] },
  {
    layer: 'function_reporting_to_executive',
    orgLevels: ['division', 'standalone_department'],
  },
  { layer: 'function_reporting_to_l1', orgLevels: ['reporting_department'] },
  { layer: 'individual_contributor', orgLevels: ['unit'] },
];

/** Reverse mapping for `down` — see the lossiness note in the header. */
const ORG_LEVELS_BY_LAYER = [
  { layer: 'executive_enterprise', orgLevels: ['cluster'] },
  {
    layer: 'function_reporting_to_executive',
    orgLevels: ['division', 'standalone_department'],
  },
  { layer: 'function_reporting_to_l1', orgLevels: ['reporting_department'] },
  { layer: 'individual_contributor', orgLevels: ['unit'] },
];

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tier = await queryInterface.describeTable('tier');

    if (!tier.organizationalLayer) {
      await queryInterface.sequelize.query(
        `CREATE TYPE "${LAYER_ENUM}" AS ENUM (${ORG_LAYERS.map(
          (layer) => `'${layer}'`,
        ).join(', ')});`,
      );

      // Nullable first: the backfill needs somewhere to write before the
      // NOT NULL can hold.
      await queryInterface.addColumn('tier', 'organizationalLayer', {
        type: `"${LAYER_ENUM}"`,
        allowNull: true,
      });

      for (const { layer, orgLevels } of LAYER_BY_ORG_LEVEL) {
        await queryInterface.sequelize.query(
          `UPDATE "tier" SET "organizationalLayer" = :layer
             WHERE "id" IN (
               SELECT DISTINCT "tierId" FROM "tier_organizational_level"
                WHERE "orgLevel" IN (:orgLevels)
             );`,
          { replacements: { layer, orgLevels } },
        );
      }

      // Fail loudly rather than leave a NULL behind a NOT NULL we can't set.
      const [unmapped] = await queryInterface.sequelize.query(
        'SELECT "id", "name" FROM "tier" WHERE "organizationalLayer" IS NULL;',
        { type: Sequelize.QueryTypes.SELECT },
      );

      if (unmapped) {
        throw new Error(
          `AOP-6914 backfill: tier ${unmapped.id} ("${unmapped.name}") has no ` +
            'organizational-level rows to map to a layer. Resolve the row ' +
            'before re-running this migration.',
        );
      }

      await queryInterface.changeColumn('tier', 'organizationalLayer', {
        type: `"${LAYER_ENUM}"`,
        allowNull: false,
      });
    }

    await queryInterface.dropTable('tier_organizational_level', {
      cascade: true,
    });
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_tier_organizational_level_orgLevel";',
    );
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.query(
      `CREATE TYPE "enum_tier_organizational_level_orgLevel" AS ENUM
         ('cluster', 'division', 'standalone_department',
          'reporting_department', 'unit');`,
    );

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
        type: '"enum_tier_organizational_level_orgLevel"',
        allowNull: false,
        primaryKey: true,
      },
    });

    for (const { layer, orgLevels } of ORG_LEVELS_BY_LAYER) {
      for (const orgLevel of orgLevels) {
        await queryInterface.sequelize.query(
          `INSERT INTO "tier_organizational_level" ("tierId", "orgLevel")
             SELECT "id", :orgLevel FROM "tier"
              WHERE "organizationalLayer" = :layer
             ON CONFLICT DO NOTHING;`,
          { replacements: { layer, orgLevel } },
        );
      }
    }

    const tier = await queryInterface.describeTable('tier');
    if (tier.organizationalLayer) {
      await queryInterface.removeColumn('tier', 'organizationalLayer');
    }
    await queryInterface.sequelize.query(
      `DROP TYPE IF EXISTS "${LAYER_ENUM}";`,
    );
  },
};
