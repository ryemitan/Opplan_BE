module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      'TRUNCATE TABLE "dashboard_items_data"',
    );
    await queryInterface.sequelize.query('TRUNCATE TABLE "dashboard_data" ');

    await queryInterface.addColumn('dashboard_data', 'total_expenses', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });

    await queryInterface.addColumn('dashboard_data', 'timeline', {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('dashboard_data', 'timeline');
    await queryInterface.removeColumn('dashboard_data', 'total_expenses');
  },
};
