module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('division');
    await queryInterface.addConstraint('division', {
      fields: ['shortName'],
      type: 'unique',
      name: 'division_unique_shortName_constraint',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint(
      'division',
      'division_unique_shortName_constraint',
    );
  },
};
