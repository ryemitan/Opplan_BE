module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('user_role');
    await queryInterface.bulkDelete('user');
    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.TEXT,
    });
    await queryInterface.sequelize.query(
      'drop type if exists enum_user_role_role;',
    );
    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.ENUM(
        'standard_user',
        'platform_administrator',
        'division_administrator',
        'department_administrator',
      ),
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.TEXT,
    });
    await queryInterface.sequelize.query(
      'drop type if exists enum_user_role_role;',
    );
    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.ENUM(
        'system_administrator',
        'cluster_administrator',
        'division_administrator',
        'department_administrator',
      ),
    });
  },
};
