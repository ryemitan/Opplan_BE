import { DataTypes } from 'sequelize';

module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.createTable('hd_other_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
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
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      percentage: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.dropTable('hd_other_activities');
  }
};
