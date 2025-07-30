import { QueryInterface, DataTypes, Sequelize } from 'sequelize';
import { ActivityDuplicateStatus } from '@common/enums/activity-duplicate-status.enum';

module.exports = {
  async up(queryInterface: QueryInterface) {
    await queryInterface.createTable('activity_duplication_group', {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      activityDuplicateId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: 'activity_duplicate',
          key: 'id',
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      documentId: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      stepId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM(...Object.values(ActivityDuplicateStatus)),
        defaultValue: ActivityDuplicateStatus.PENDING,
        allowNull: false,
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    // Add indexes for faster lookups
    await queryInterface.addIndex('activity_duplication_group', ['documentId']);
    await queryInterface.addIndex('activity_duplication_group', ['stepId']);
    await queryInterface.addIndex('activity_duplication_group', ['status']);
    await queryInterface.addIndex('activity_duplication_group', [
      'activityDuplicateId',
    ]);
  },

  async down(queryInterface: QueryInterface) {
    await queryInterface.dropTable('activity_duplication_group');
  },
};
