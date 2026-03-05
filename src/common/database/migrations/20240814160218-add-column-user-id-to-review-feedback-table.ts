module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('review_feedback', 'userId', {
      type: Sequelize.INTEGER,
      references: {
        model: 'user',
        key: 'id',
      },
      allowNull: false,
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('review_feedback', 'userId');
  },
};
