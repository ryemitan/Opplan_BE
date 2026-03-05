module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('operational_plan_review', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      documentId: {
        allowNull: false,
        type: Sequelize.TEXT,
      },
      requesterId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'user',
          key: 'id',
        },
      },
      linkedReviewId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'operational_plan_review',
          key: 'id',
        },
      },
      isFinalReview: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      isClosed: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      entityType: {
        type: Sequelize.ENUM(['Department', 'Division']),
        allowNull: false,
      },
      entityId: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      status: {
        type: Sequelize.ENUM(['approved', 'pending', 'rejected', 'altered']),
        allowNull: false,
        defaultValue: 'pending',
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
    await queryInterface.dropTable('operational_plan_review');
  },
};
