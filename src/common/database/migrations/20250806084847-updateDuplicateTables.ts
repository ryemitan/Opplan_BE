module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'alter table activity_duplication_group  ADD CONSTRAINT "unique_stepId" UNIQUE ("stepId");',
    );
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'alter table activity_duplication_group DROP CONSTRAINT  "unique_stepId";',
    );
  },
};
