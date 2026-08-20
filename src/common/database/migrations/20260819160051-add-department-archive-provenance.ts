'use strict';

/**
 * AOP-6910 (AC 12.d / 12.g) — archive provenance on `department`.
 *
 * `archivedById` records WHO performed the upgrade that archived the row, and
 * `archivedRoleSnapshot` freezes the personnel roles as they stood at archive
 * time (`[{ userId, fullName, role }]`). The snapshot is display-only: it is
 * never read by CASL, the Users screen, or any functional role query — the live
 * role assignments move to the successor division as before.
 *
 * No backfill: rows archived before this migration keep NULL for both columns,
 * which the departments list renders as an unknown archiver / empty role list.
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const departmentColumns = await queryInterface.describeTable('department');

    if (!departmentColumns.archivedById) {
      await queryInterface.addColumn('department', 'archivedById', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'user', key: 'id' },
        // Keep the archived row intact if the archiving user is ever deleted —
        // provenance degrades to "unknown" rather than blocking the delete.
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      });
    }

    if (!departmentColumns.archivedRoleSnapshot) {
      await queryInterface.addColumn('department', 'archivedRoleSnapshot', {
        type: Sequelize.JSONB,
        allowNull: true,
      });
    }
  },

  /**
   * DESTRUCTIVE — `archivedRoleSnapshot` is the ONLY record of who held which
   * role on a department before the upgrade remapped those assignments to the
   * successor division. Dropping the column does not merely un-add a field, it
   * permanently loses the AC 12.g data for every already-archived department;
   * `archivedById` is likewise unrecoverable. There is no backfill to rebuild
   * either from. Intended for pre-conversion (dev) rollback only — dump
   * `SELECT id, "archivedById", "archivedRoleSnapshot" FROM department
   * WHERE "isArchived" = TRUE` first if you run this anywhere with real data.
   */
  down: async (queryInterface) => {
    const departmentColumns = await queryInterface.describeTable('department');

    if (departmentColumns.archivedRoleSnapshot) {
      await queryInterface.removeColumn('department', 'archivedRoleSnapshot');
    }
    if (departmentColumns.archivedById) {
      await queryInterface.removeColumn('department', 'archivedById');
    }
  },
};
