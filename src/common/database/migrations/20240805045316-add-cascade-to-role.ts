module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.removeConstraint(
      'role_assignment',
      'role_assignment_roleId_fkey',
    );

    await queryInterface.addConstraint('role_assignment', {
      fields: ['roleId'],
      type: 'foreign key',
      name: 'role_assignment_roleId_fkey',
      references: {
        table: 'user_role',
        field: 'id',
      },
      onDelete: 'CASCADE',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint(
      'role_assignment',
      'role_assignment_roleId_fkey',
    );
  },
};
