module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('user');

    if (!tableDescription.jobTitleId) {
      await queryInterface.addColumn('user', 'jobTitleId', {
        type: Sequelize.INTEGER,
        references: {
          model: 'job_title',
          key: 'id',
        },
        allowNull: false,
      });
    }
  },

  down: async (queryInterface) => {
    const tableDescription = await queryInterface.describeTable('user');

    if (tableDescription.jobTitleId) {
      await queryInterface.removeColumn('user', 'jobTitleId');
    }
  },
};
