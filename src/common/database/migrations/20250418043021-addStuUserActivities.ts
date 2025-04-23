import { DataTypes } from "sequelize";

module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.createTable('stu_user_activities', {
      id: {
        type: DataTypes.TEXT,
        allowNull: false,
        primaryKey: false,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
      },
      _id: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
      },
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
        type: DataTypes.STRING(255),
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

  async down (queryInterface, Sequelize) {
    await queryInterface.dropTable('stu_user_activities');
  }
};
