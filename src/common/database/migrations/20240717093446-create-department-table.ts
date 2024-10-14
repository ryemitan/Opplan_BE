module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('department', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      type: {
        type: Sequelize.ENUM,
        values: ['Department', 'Management Unit'],
        defaultValue: 'Department',
      },
      shortName: {
        type: Sequelize.TEXT,
      },
      fullName: {
        type: Sequelize.TEXT,
      },
      clusterId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'cluster',
          key: 'id',
        },
        onDelete: 'SET NULL',
        allowNull: true,
      },
      divisionId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'division',
          key: 'id',
        },
        onDelete: 'CASCADE',
        allowNull: true,
      },
      headOfDepartmentOrManagementUnitId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'user',
          key: 'id',
        },
        onDelete: 'SET NULL',
        allowNull: true,
      },
      hasAnOpPlan: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('department');
  },
};
