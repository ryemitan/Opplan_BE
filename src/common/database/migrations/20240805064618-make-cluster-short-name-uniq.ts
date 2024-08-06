'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('cluster');
    await queryInterface.addConstraint('cluster', {
      fields: ['shortName'],
      type: 'unique',
      name: 'cluster_unique_shortName_constraint',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint(
      'cluster',
      'cluster_unique_shortName_constraint',
    );
  },
};
