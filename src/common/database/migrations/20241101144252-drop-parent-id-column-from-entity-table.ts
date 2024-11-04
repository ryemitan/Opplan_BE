module.exports = {
  async up(queryInterface) {
    await queryInterface.removeColumn('activity', 'parentId');
  },

  async down() {},
};
