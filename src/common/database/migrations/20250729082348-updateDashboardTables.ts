module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'TRUNCATE TABLE "dashboard_items_data"',
    );
    await queryInterface.sequelize.query('TRUNCATE TABLE "dashboard_data" ');

    await queryInterface.renameColumn(
      'dashboard_data',
      'subactivity_id',
      'activity_id',
    );

    await queryInterface.addColumn('dashboard_items_data', 'object_name', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    await queryInterface.addColumn('dashboard_items_data', 'object_budget', {
      type: Sequelize.DECIMAL,
      allowNull: true,
    });

    await queryInterface.addColumn('dashboard_items_data', 'step_count', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.removeColumn(
      'dashboard_items_data',
      'step_count',
    );
    await queryInterface.sequelize.removeColumn(
      'dashboard_items_data',
      'object_budget',
    );
    await queryInterface.sequelize.removeColumn(
      'dashboard_items_data',
      'object_name',
    );
    await queryInterface.renameColumn(
      'dashboard_data',
      'activity_id',
      'subactivity_id',
    );
  },
};
