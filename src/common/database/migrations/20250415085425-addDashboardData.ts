import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `CREATE EXTENSION IF NOT EXISTS "pgcrypto";`,
    );
    await queryInterface.createTable('dashboard_data', {
      id: {
        type: DataTypes.TEXT,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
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
        defaultValue: null,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: null,
      },
      subactivity_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      step_name: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      step_budget: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      manpower_ids: {
        type: DataTypes.ARRAY(DataTypes.INTEGER),
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      target_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('dashboard_data');
  },
};
