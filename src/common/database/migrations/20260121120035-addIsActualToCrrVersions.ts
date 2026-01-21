module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (tx) => {
      // add column
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version ADD COLUMN IF NOT EXISTS "isActual" BOOLEAN NOT NULL DEFAULT false;`,
        { transaction: tx },
      );

      // mark existing versions as isActual = true (one for each glSubheadId; the most recent one by createdAt)
      await queryInterface.sequelize.query(
        `UPDATE public.crr_gl_subhead_version AS v1 SET "isActual" = true
        FROM (
          SELECT DISTINCT ON ("glSubheadId") id
          FROM public.crr_gl_subhead_version
          WHERE "isDeleted" = false AND "isValidated" = true
          ORDER BY "glSubheadId", "versionNumber" DESC, "createdAt" DESC, id DESC
        ) AS v2
        WHERE v1.id = v2.id;`,
        { transaction: tx },
      );

      // create index on isActual to limit 1 isActual = true per glSubheadId
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS crr_gl_subhead_version_glsubheadid_isactual_idx
        ON public.crr_gl_subhead_version ("glSubheadId")
        WHERE "isActual" = true;`,
        { transaction: tx },
      );

      // check index
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version
        ADD CONSTRAINT crr_gl_subhead_version_actual_guard_chk
        CHECK (NOT "isActual" OR ("isDeleted" = false AND "isValidated" = true));`,
        { transaction: tx },
      );
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (tx) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version
        DROP CONSTRAINT IF EXISTS crr_gl_subhead_version_actual_guard_chk;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `DROP INDEX IF EXISTS crr_gl_subhead_version_glsubheadid_isactual_idx;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version DROP COLUMN IF EXISTS "isActual";`,
        { transaction: tx },
      );
    });
  },
};
