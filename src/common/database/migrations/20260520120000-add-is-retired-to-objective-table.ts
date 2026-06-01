module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('objective');

    if (!tableDescription.isRetired) {
      await queryInterface.addColumn('objective', 'isRetired', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }
  },

  down: async (queryInterface) => {
    const tableDescription = await queryInterface.describeTable('objective');

    if (tableDescription.isRetired) {
      await queryInterface.removeColumn('objective', 'isRetired');
    }
  },
};
