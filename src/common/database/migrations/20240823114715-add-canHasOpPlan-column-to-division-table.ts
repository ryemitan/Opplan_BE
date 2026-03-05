module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('division', 'canHasAnOpPlan', {
      type: Sequelize.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('division', 'canHasAnOpPlan');
  },
};
