module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.query(
      'alter table measure alter column "measureName" type text using "measureName"::text;',
    );
    await queryInterface.sequelize.query(
      'alter table measure alter column description type text using description::text;',
    );
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.query(
      'alter table measure alter column "measureName" type varchar(255) using "measureName"::varchar(255);',
    );
    await queryInterface.sequelize.query(
      'alter table measure alter column description type varchar(255) using description::varchar(255);',
    );
  },
};
