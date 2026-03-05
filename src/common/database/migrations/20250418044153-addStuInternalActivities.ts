import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('stu_internal_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      percentage: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      activities_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('stu_internal_activities');
  },
};
