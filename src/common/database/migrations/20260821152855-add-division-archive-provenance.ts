'use strict';

/**
 * AOP-7082 (AC 12.d / 12.g) — archive provenance on `division`, the mirror of
 * `20260819160051-add-department-archive-provenance` for the demotion direction.
 *
 * `archivedById` records WHO performed the downgrade that archived the row, and
 * `archivedRoleSnapshot` freezes the personnel roles as they stood at archive
 * time (`[{ userId, fullName, role }]`). The snapshot is display-only: it is
 * never read by CASL, the Users screen, or any functional role query — the live
 * role assignments move to the successor department as before.
 *
 * No index on `archivedById`: the divisions list joins it to `user.id`, i.e. by
 * the user table's PRIMARY KEY. An index on the FK column would only serve a
 * reverse "which divisions did user X archive?" lookup, which no query performs
 * — and the department precedent adds none either.
 *
 * No backfill: rows archived before this migration keep NULL for both columns,
 * which the divisions list renders as an unknown archiver / empty role list.
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const divisionColumns = await queryInterface.describeTable('division');

    if (!divisionColumns.archivedById) {
      await queryInterface.addColumn('division', 'archivedById', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'user', key: 'id' },
        // Keep the archived row intact if the archiving user is ever deleted —
        // provenance degrades to "unknown" rather than blocking the delete.
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      });
    }

    if (!divisionColumns.archivedRoleSnapshot) {
      await queryInterface.addColumn('division', 'archivedRoleSnapshot', {
        type: Sequelize.JSONB,
        allowNull: true,
      });
    }
  },

  /**
   * DESTRUCTIVE — `archivedRoleSnapshot` is the ONLY record of who held which
   * role on a division before the downgrade remapped those assignments to the
   * successor department. Dropping the column does not merely un-add a field, it
   * permanently loses the AC 12.g data for every already-archived division;
   * `archivedById` is likewise unrecoverable. There is no backfill to rebuild
   * either from. Intended for pre-conversion (dev) rollback only — dump
   * `SELECT id, "archivedById", "archivedRoleSnapshot" FROM division
   * WHERE "isArchived" = TRUE` first if you run this anywhere with real data.
   */
  down: async (queryInterface) => {
    const divisionColumns = await queryInterface.describeTable('division');

    if (divisionColumns.archivedRoleSnapshot) {
      await queryInterface.removeColumn('division', 'archivedRoleSnapshot');
    }
    if (divisionColumns.archivedById) {
      await queryInterface.removeColumn('division', 'archivedById');
    }
  },
};
