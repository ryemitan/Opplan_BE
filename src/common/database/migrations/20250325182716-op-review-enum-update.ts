module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.dropTable('review_feedback');
    await queryInterface.dropTable('operational_plan_review');

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS enum_operational_plan_review_status CASCADE;'
    );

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
      reviewerId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: 'user',
          key: 'id',
        },
      },
      previousReviewId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        onDelete: 'CASCADE',
        references: {
          model: 'operational_plan_review',
          key: 'id',
        },
      },
      isClosed: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      status: {
        type: Sequelize.ENUM('approved', 'pending', 'rejected', 'altered'),
        allowNull: false,
        defaultValue: 'pending',
      },
      reviewStage: {
        type: Sequelize.ENUM(
          'department_review',
          'division_review',
          'platform_administrator_review',
          'executive_review'
        ),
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
    await queryInterface.dropTable('operational_plan_review');
    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS enum_operational_plan_review_status CASCADE;'
    );
  },
};
