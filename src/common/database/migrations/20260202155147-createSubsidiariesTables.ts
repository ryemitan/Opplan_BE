module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('subsidiary', {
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
      canHasAnOpPlan: {
        type: Sequelize.BOOLEAN,
        defaultValue: true,
        allowNull: false,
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

    await queryInterface.createTable('work_programs_to_subsidiaries', {
      workProgramId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        references: {
          model: 'work_program',
          key: 'id',
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      subsidiaryId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        references: {
          model: 'subsidiary',
          key: 'id',
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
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

    // update enum enum_user_role_role
    await queryInterface.sequelize.query(`
      ALTER TYPE enum_user_role_role
      ADD VALUE IF NOT EXISTS 'subsidiary_ceo';
    `);
    await queryInterface.sequelize.query(`
      ALTER TYPE enum_user_role_role
      ADD VALUE IF NOT EXISTS 'subsidiary_administrator';
    `);

    // update enum enum_role_assignment_entityType
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_role_assignment_entityType"
      ADD VALUE IF NOT EXISTS 'subsidiary';
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('work_programs_to_subsidiaries');
    await queryInterface.dropTable('subsidiary');
  },
};
