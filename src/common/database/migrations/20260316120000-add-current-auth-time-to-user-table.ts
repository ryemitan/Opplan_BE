module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('user');

    if (!tableDescription.currentAuthTime) {
      await queryInterface.addColumn('user', 'currentAuthTime', {
        type: Sequelize.BIGINT,
        allowNull: true,
      });
    }
  },

  down: async (queryInterface) => {
    const tableDescription = await queryInterface.describeTable('user');

    if (tableDescription.currentAuthTime) {
      await queryInterface.removeColumn('user', 'currentAuthTime');
    }
  },
};
