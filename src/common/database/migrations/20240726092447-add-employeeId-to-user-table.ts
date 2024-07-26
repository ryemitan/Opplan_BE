module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('user', 'employeeId', {
      type: Sequelize.UUID,
      unique: true,
      defaultValue: Sequelize.UUIDV4,
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('user', 'employeeId');
  },
};
