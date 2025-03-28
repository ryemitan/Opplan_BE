module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('help_support_faq', 'position', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,  // Set a default value if required
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('help_support_faq', 'position');
  },
};
