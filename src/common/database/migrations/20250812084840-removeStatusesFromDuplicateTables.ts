module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'alter table activity_duplication_group  ADD column "isResolved" boolean not null default false;',
    );
    await queryInterface.sequelize.query(
      'update activity_duplication_group set "isResolved" = true where status != \'PENDING\';',
    );
    await queryInterface.sequelize.query(
      "delete from activity_duplication_group where status = 'REJECTED';",
    );
    await queryInterface.sequelize.query(
      'alter table activity_duplication_group drop column "status";',
    );
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'alter table activity_duplication_group  ADD column "status" boolean not null default false;',
    );

    await queryInterface.sequelize.query(
      'update activity_duplication_group set "status" = \'PENDING\' where isResolved false;',
    );

    await queryInterface.sequelize.query(
      'update activity_duplication_group set "status" = \'RESOLVED\' where isResolved true;',
    );

    await queryInterface.sequelize.query(
      'alter table activity_duplication_group drop column  "isResolved";',
    );
  },
};
