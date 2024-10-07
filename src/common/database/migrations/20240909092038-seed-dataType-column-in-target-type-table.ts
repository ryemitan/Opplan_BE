module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE "target_type"
      SET "dataType" = "title"
    `);
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('target_type', 'dataType');
  },
};
