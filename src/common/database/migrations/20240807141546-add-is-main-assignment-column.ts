module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('role_assignment', 'isMainAssignment', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('role_assignment', 'isMainAssignment');
  },
};
