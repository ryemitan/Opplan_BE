import { DataTypes } from 'sequelize';

module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.createTable('hd_items_data', {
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
        allowNull: false,
      },
      type: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      activities_status: {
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
    await queryInterface.dropTable('hd_items_data');
  }
};
