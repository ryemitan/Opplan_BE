import { DataTypes } from 'sequelize';

module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.createTable('hd_table_info', {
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
      type: {
        type: DataTypes.TEXT,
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
      department_name: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      target_date: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.dropTable('hd_table_info');
  }
};
