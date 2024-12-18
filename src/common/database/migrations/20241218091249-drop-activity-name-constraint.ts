module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(
      'alter table activity drop constraint activity_name_key;',
    );
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query(
      'alter table activity add constraint activity_name_key unique (name);',
    );
  },
};
