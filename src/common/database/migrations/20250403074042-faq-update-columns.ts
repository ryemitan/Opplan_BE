module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('help_support_faq', 'title', {
      type: Sequelize.STRING(300), 
      allowNull: false,
    });

    await queryInterface.changeColumn('help_support_faq', 'description', {
      type: Sequelize.STRING(900),
      allowNull: false,
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('help_support_faq', 'title', {
      type: Sequelize.STRING(255), 
      allowNull: false,
    });

    await queryInterface.changeColumn('help_support_faq', 'description', {
      type: Sequelize.STRING(255), 
      allowNull: false,
    });
  },
};
