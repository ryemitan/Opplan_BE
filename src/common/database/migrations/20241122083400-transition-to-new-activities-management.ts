module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('activity', 'responsibleDivisionId', {
      type: Sequelize.INTEGER,
      references: {
        model: 'division',
        key: 'id',
      },
      allowNull: true,
    });

    await queryInterface.addColumn('activity', 'responsibleDepartmentId', {
      type: Sequelize.INTEGER,
      references: {
        model: 'department',
        key: 'id',
      },
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('activity', 'responsibleDivisionId');
    await queryInterface.removeColumn('activity', 'responsibleDepartmentId');
  },
};
