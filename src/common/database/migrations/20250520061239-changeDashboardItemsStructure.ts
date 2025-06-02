module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'TRUNCATE TABLE "dashboard_items_data" ',
    );
    await queryInterface.sequelize.query('TRUNCATE TABLE "dashboard_data" ');

    await queryInterface.addColumn('dashboard_data', 'opplan_id', {
      type: Sequelize.TEXT,
      allowNull: false,
    });
    await queryInterface.addColumn('dashboard_items_data', 'opplan_id', {
      type: Sequelize.TEXT,
      allowNull: false,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('dashboard_items_data', 'opplan_id');
    await queryInterface.removeColumn('dashboard_data', 'opplan_id');
  },
};
