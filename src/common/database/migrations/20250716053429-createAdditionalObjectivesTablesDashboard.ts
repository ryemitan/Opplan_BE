import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('hd_objectives', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_name: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      child_objective_tier: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      child_objective_key_activities_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_initiatives_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_programmes_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_activities_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
    });

    await queryInterface.createTable('md_objectives', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(50),
        allowNull: true,
      },
      email: {
        type: DataTypes.TEXT,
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
      child_objective_name: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      child_objective_tier: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      child_objective_key_activities_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_initiatives_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_programmes_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      child_objective_activities_count: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('hd_objectives');
    await queryInterface.dropTable('md_objectives');
  },
};
