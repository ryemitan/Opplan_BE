module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('help_support_faq', 'createdAt', {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.fn('NOW'), 
    });

    await queryInterface.addColumn('help_support_faq', 'updatedAt', {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.fn('NOW'),
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('help_support_faq', 'createdAt');
    await queryInterface.removeColumn('help_support_faq', 'updatedAt');
  },
};
