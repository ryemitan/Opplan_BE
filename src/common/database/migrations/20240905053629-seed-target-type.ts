module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert('target_type', [
      {
        title: 'date',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'currency',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'number',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'percentage',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'text',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('target_type', null, {});
  },
};
