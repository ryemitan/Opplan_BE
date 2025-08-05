import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('work_program', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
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

    await queryInterface.createTable('work_programs_to_departments', {
      workProgramId: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        references: {
          model: 'work_program',
          key: 'id',
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      departmentId: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        references: {
          model: 'department',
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

    await queryInterface.createTable('work_programs_to_divisions', {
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
      divisionId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        references: {
          model: 'division',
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

    await queryInterface.bulkInsert('work_program', [
      {
        name: 'Pillar 1: Promote Intra-Africa trade and AfCFTA implementation',
      },
      {
        name: 'Pillar 2: Facilitate Industrialization and Export Development in Africa',
      },
      {
        name: 'Pillar 3: Strengthen Leadership in Global Trade Banking in Africa',
      },
      {
        name: 'Pillar 4: Improve Financial Sustainability',
      },
      {
        name: 'Objective 5: Improve Stakeholder Satisfaction',
      },
      {
        name: 'Objective 6: Improve Business Development',
      },
      {
        name: 'Objective 7: Improve Stakeholder Engagement',
      },
      {
        name: 'Objective 8: Improve Operating Efficiency',
      },
      {
        name: 'Objective 9: Strengthen Enterprise Risk Management',
      },
      {
        name: 'Objective 10: Improve Organisational Structure and Capacity',
      },
      {
        name: 'DIGITAL BUSINESS',
      },
      {
        name: 'AFREXIMBANK SUBSIDIARIES',
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('work_programs_to_divisions');
    await queryInterface.dropTable('work_programs_to_departments');
    await queryInterface.dropTable('work_program');
  },
};
