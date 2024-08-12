'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, _Sequelize) {
    await queryInterface.sequelize.query(`
        ALTER table unit
            DROP CONSTRAINT "unit_departmentId_fkey",
            ADD CONSTRAINT "unit_departmentId_fkey"
                FOREIGN KEY ("departmentId") REFERENCES department(id) ON DELETE RESTRICT;
    `);
  },

  async down(queryInterface, _Sequelize) {
    await queryInterface.sequelize.query(`
        ALTER table unit
            DROP CONSTRAINT "unit_departmentId_fkey",
            ADD CONSTRAINT "unit_departmentId_fkey"
                FOREIGN KEY ("departmentId") REFERENCES division(id) ON DELETE RESTRICT;
    `);
  },
};
