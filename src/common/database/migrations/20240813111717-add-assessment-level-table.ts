module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('assessment_level', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      title: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      type: {
        type: Sequelize.ENUM('op', 'objective'),
        allowNull: false,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.fn('NOW'),
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.fn('NOW'),
      },
    });

    await queryInterface.addConstraint('assessment_level', {
      fields: ['title', 'type'],
      type: 'unique',
      name: 'unique_assessment_level_title_type',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('assessment_level');
  },
};
