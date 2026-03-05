import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('ex_items_data', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(255),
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
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      cluster_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      department_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      type: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      activities_status: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    });

    await queryInterface.createTable('ex_general_metrics', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(255),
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
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      cluster_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      department_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      workdays: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      timeline: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      total_expenses: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    });

    await queryInterface.createTable('ex_top_info', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(255),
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
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      cluster_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      department_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      division_name: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      subactivities: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('ex_items_data');
    await queryInterface.dropTable('ex_general_metrics');
    await queryInterface.dropTable('ex_top_info');
  },
};
