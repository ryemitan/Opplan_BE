module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `CREATE EXTENSION IF NOT EXISTS pg_trgm`,
    );
    await queryInterface.sequelize.query(`
      CREATE INDEX work_entity_lower_name_trgm_idx
      ON work_entity
      USING gin ((lower(name::text)) gin_trgm_ops)
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DROP INDEX IF EXISTS work_entity_lower_name_trgm_idx`,
    );
    await queryInterface.sequelize.query(`DROP EXTENSION IF EXISTS pg_trgm`);
  },
};
