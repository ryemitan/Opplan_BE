import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('hd_external_activities', {
      year: {
        type: DataTypes.INTEGER,
      },
      status: {
        type: DataTypes.TEXT,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
      },
      department_id: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      percentage: {
        type: DataTypes.DECIMAL,
      },
      activities_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
      },
      step_status: {
        type: DataTypes.TEXT,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
      },
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('hd_external_activities');
  },
};
