import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('dashboard_objective_data', {
      id: {
        type: DataTypes.TEXT,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
      },
      opplan_id: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      title: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      entity_type: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      entity_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      main_objective_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      main_objective_name: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      main_objective_tier: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_name: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      child_objective_tier: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_key_activities_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
      child_objective_initiatives_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
      child_objective_programmes_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
      child_objective_activities_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('dashboard_objective_data');
  },
};
