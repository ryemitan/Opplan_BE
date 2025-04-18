import { DataTypes } from 'sequelize';

module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.createTable('stu_table_info', {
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
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      description: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      target_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      department: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      overdue: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      rank: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.dropTable('stu_table_info');
  }
};
