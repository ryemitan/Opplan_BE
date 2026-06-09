module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableDescription = await queryInterface.describeTable('cluster');

    if (!tableDescription.reportingToClusterId) {
      await queryInterface.addColumn('cluster', 'reportingToClusterId', {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'cluster',
          key: 'id',
        },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      });

      await queryInterface.addIndex('cluster', ['reportingToClusterId'], {
        name: 'cluster_reporting_to_cluster_id_idx',
      });
    }
  },

  down: async (queryInterface) => {
    const tableDescription = await queryInterface.describeTable('cluster');

    if (tableDescription.reportingToClusterId) {
      await queryInterface.removeIndex(
        'cluster',
        'cluster_reporting_to_cluster_id_idx',
      );
      await queryInterface.removeColumn('cluster', 'reportingToClusterId');
    }
  },
};
