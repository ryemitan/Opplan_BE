module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'ALTER TABLE hd_objectives ADD COLUMN IF NOT EXISTS child_objective_projects INTEGER DEFAULT 0;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE md_objectives ADD COLUMN IF NOT EXISTS child_objective_projects INTEGER DEFAULT 0;',
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      'ALTER TABLE hd_objectives DROP COLUMN IF EXISTS child_objective_projects;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE md_objectives DROP COLUMN IF EXISTS child_objective_projects;',
    );
  },
};
