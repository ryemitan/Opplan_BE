module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('division', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      shortName: {
        type: Sequelize.TEXT,
      },
      fullName: {
        type: Sequelize.TEXT,
      },
      clusterId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'cluster',
          key: 'id',
        },
        onDelete: 'SET NULL',
        allowNull: true,
      },
      managingDirectorId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'user',
          key: 'id',
        },
        onDelete: 'SET NULL',
        allowNull: true,
      },
      hasAnOpPlan: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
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
    await queryInterface.dropTable('division');
  },
};
