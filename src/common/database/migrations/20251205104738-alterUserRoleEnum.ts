module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `ALTER TYPE enum_user_role_role ADD VALUE IF NOT EXISTS 'crr_administrator';`,
    );
  },
};
