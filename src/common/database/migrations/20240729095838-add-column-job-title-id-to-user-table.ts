module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('user', 'jobTitleId', {
      type: Sequelize.INTEGER,
      references: {
        model: 'job_title',
        key: 'id',
      },
      allowNull: false,
    });
  },

  down: async (queryInterface) => {
    await queryInterface.removeColumn('user', 'jobTitleId');
  },
};
