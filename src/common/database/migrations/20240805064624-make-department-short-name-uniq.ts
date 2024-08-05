module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('department');
    await queryInterface.addConstraint('department', {
      fields: ['shortName'],
      type: 'unique',
      name: 'department_unique_shortName_constraint',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint(
      'department',
      'department_unique_shortName_constraint',
    );
  },
};
