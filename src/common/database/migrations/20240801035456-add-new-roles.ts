module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.TEXT,
    });
    await queryInterface.sequelize.query('drop type enum_user_role_role;');

    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.ENUM(
        'standard_user',
        'platform_administrator',
        'division_administrator',
        'department_administrator',
        'special_assistant',
        'delegated_authority',
        'personal_assistant',
        'executive',
        'office_manager',
        'managing_director',
        'head_of_department_or_management_unit',
      ),
    });
    await queryInterface.sequelize.query('');
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.TEXT,
    });
    await queryInterface.sequelize.query('drop type enum_user_role_role;');
    await queryInterface.changeColumn('user_role', 'role', {
      type: Sequelize.ENUM(
        'standard_user',
        'platform_administrator',
        'division_administrator',
        'department_administrator',
      ),
    });
  },
};
