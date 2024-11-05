module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('activity_step', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      activityId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'activity',
          key: 'id',
        },
        onDelete: 'CASCADE',
        allowNull: false,
      },
      documentId: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('activity_step');
  },
};
