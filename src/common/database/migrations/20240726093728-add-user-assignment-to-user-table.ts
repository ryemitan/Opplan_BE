module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('user', 'assignment', {
      type: Sequelize.ENUM,
      values: ['department', 'division', 'cluster'],
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('user', 'assignment');
    await queryInterface.sequelize.query('DROP TYPE "enum_user_assignment";');
  },
};
