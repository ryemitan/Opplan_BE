module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert('assessment_level', [
      {
        id: 1,
        title: 'Tier 1',
        type: 'op',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 2,
        title: 'Tier 1.75',
        type: 'op',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 3,
        title: 'Tier 2',
        type: 'op',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 4,
        title: 'Tier 3',
        type: 'op',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 5,
        title: 'Tier 1',
        type: 'objective',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 6,
        title: 'Tier 1.75',
        type: 'objective',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 7,
        title: 'Tier 2',
        type: 'objective',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('assessment_level', null, {});
  },
};
