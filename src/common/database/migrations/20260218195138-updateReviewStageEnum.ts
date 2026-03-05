module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_enum 
          WHERE enumlabel = 'subsidiary_review' 
          AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'enum_operational_plan_review_reviewStage')
        ) THEN
          ALTER TYPE "enum_operational_plan_review_reviewStage" ADD VALUE 'subsidiary_review';
        END IF;
      END$$;
    `);
  },

  async down(queryInterface, Sequelize) {},
};
