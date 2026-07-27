'use strict';

/**
 * AOP-4875 Phase 1 — archiving foundation.
 *
 * Adds the archive flags + conversion-link columns to `department` and
 * `division`, and swaps each table's plain `shortName` UNIQUE constraint for a
 * PARTIAL unique index (`WHERE "isArchived" = FALSE`). The partial index lets a
 * dept -> div -> dept round-trip reuse the archived row's name while still
 * blocking two LIVE rows from sharing a name. The global `unique_short_names`
 * registry remains authoritative for live entities.
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const departmentColumns = await queryInterface.describeTable('department');

    if (!departmentColumns.isArchived) {
      await queryInterface.addColumn('department', 'isArchived', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }
    if (!departmentColumns.archivedAt) {
      await queryInterface.addColumn('department', 'archivedAt', {
        type: Sequelize.DATE,
        allowNull: true,
      });
    }
    if (!departmentColumns.convertedToDivisionId) {
      await queryInterface.addColumn('department', 'convertedToDivisionId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'division', key: 'id' },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      });
    }

    const divisionColumns = await queryInterface.describeTable('division');

    if (!divisionColumns.isArchived) {
      await queryInterface.addColumn('division', 'isArchived', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }
    if (!divisionColumns.archivedAt) {
      await queryInterface.addColumn('division', 'archivedAt', {
        type: Sequelize.DATE,
        allowNull: true,
      });
    }
    if (!divisionColumns.convertedToDepartmentId) {
      await queryInterface.addColumn('division', 'convertedToDepartmentId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'department', key: 'id' },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      });
    }

    // Swap table-level UNIQUE -> partial unique index (live rows only).
    // The original constraints were created via Sequelize `addConstraint`
    // without quoting, so Postgres folded the names to lowercase
    // (`*_unique_shortname_constraint`). Drop the lowercase name (the one that
    // actually exists); also drop the quoted-camelCase variant defensively in
    // case an environment ever created it that way.
    await queryInterface.sequelize.query(
      'ALTER TABLE "department" DROP CONSTRAINT IF EXISTS "department_unique_shortname_constraint";',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE "department" DROP CONSTRAINT IF EXISTS "department_unique_shortName_constraint";',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE "division" DROP CONSTRAINT IF EXISTS "division_unique_shortname_constraint";',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE "division" DROP CONSTRAINT IF EXISTS "division_unique_shortName_constraint";',
    );
    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "department_short_name_active" ON "department" ("shortName") WHERE "isArchived" = FALSE;',
    );
    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "division_short_name_active" ON "division" ("shortName") WHERE "isArchived" = FALSE;',
    );

    // Index the conversion-link FKs — P2 resolves historical visibility via
    // `WHERE convertedTo*Id IN (...)`.
    await queryInterface.sequelize.query(
      'CREATE INDEX IF NOT EXISTS "department_converted_to_division_id" ON "department" ("convertedToDivisionId");',
    );
    await queryInterface.sequelize.query(
      'CREATE INDEX IF NOT EXISTS "division_converted_to_department_id" ON "division" ("convertedToDepartmentId");',
    );
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query(
      'DROP INDEX IF EXISTS "department_converted_to_division_id";',
    );
    await queryInterface.sequelize.query(
      'DROP INDEX IF EXISTS "division_converted_to_department_id";',
    );

    // Restore the plain unique constraints, drop the partial indexes.
    // Caveat: if conversions have already produced archived rows sharing a
    // shortName with a live row, restoring the plain UNIQUE will fail — this
    // `down` is intended for pre-conversion (dev) rollback only.
    await queryInterface.sequelize.query(
      'DROP INDEX IF EXISTS "department_short_name_active";',
    );
    await queryInterface.sequelize.query(
      'DROP INDEX IF EXISTS "division_short_name_active";',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE "department" ADD CONSTRAINT "department_unique_shortname_constraint" UNIQUE ("shortName");',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE "division" ADD CONSTRAINT "division_unique_shortname_constraint" UNIQUE ("shortName");',
    );

    const departmentColumns = await queryInterface.describeTable('department');
    if (departmentColumns.convertedToDivisionId) {
      await queryInterface.removeColumn('department', 'convertedToDivisionId');
    }
    if (departmentColumns.archivedAt) {
      await queryInterface.removeColumn('department', 'archivedAt');
    }
    if (departmentColumns.isArchived) {
      await queryInterface.removeColumn('department', 'isArchived');
    }

    const divisionColumns = await queryInterface.describeTable('division');
    if (divisionColumns.convertedToDepartmentId) {
      await queryInterface.removeColumn('division', 'convertedToDepartmentId');
    }
    if (divisionColumns.archivedAt) {
      await queryInterface.removeColumn('division', 'archivedAt');
    }
    if (divisionColumns.isArchived) {
      await queryInterface.removeColumn('division', 'isArchived');
    }
  },
};
