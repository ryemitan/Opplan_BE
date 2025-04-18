import { DataTypes } from "sequelize";

module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.createTable('dashboard_items_data', {
      id: {
        type: DataTypes.TEXT,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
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
      object_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: null,
      },
      object_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      type: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      created_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal('NOW()'),
      },
      updated_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal('NOW()'),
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
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.dropTable('dashboard_items_data');
  }
};
