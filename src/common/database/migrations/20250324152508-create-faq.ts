module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('help_support_faq', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      title: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      description: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      isShown: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true, 
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('help_support_faq');
  },
};