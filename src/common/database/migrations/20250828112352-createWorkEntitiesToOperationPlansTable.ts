module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('work_entities_to_operation_plans', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      workEntityId: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        references: {
          model: 'work_entity',
          key: 'id',
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      operationPlanId: {
        type: Sequelize.STRING,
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

    await queryInterface.addConstraint('work_entities_to_operation_plans', {
      type: 'unique',
      name: 'uq_weop_pair',
      fields: ['workEntityId', 'operationPlanId'],
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('work_entities_to_operation_plans');
  },
};
