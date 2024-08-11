module.exports = {
  up: async (queryInterface) => {
    await queryInterface.removeColumn('user', 'assignment');
    await queryInterface.sequelize.query('drop type enum_user_assignment;');
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('user', 'assignment', {
      type: Sequelize.ENUM(['department', 'division', 'cluster']),
      allowNull: false,
    });
  },
};
