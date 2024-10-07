module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('target_type', 'dataType', {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('target_type', 'dataType');
  },
};
