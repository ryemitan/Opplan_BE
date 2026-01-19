module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (tx) => {
      // add columns
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version ADD COLUMN IF NOT EXISTS "isValidated" BOOLEAN DEFAULT true;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row ADD COLUMN IF NOT EXISTS "divisionId" INTEGER REFERENCES public.division(id) ON DELETE SET NULL;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row ADD COLUMN IF NOT EXISTS "departmentId" INTEGER REFERENCES public.department(id) ON DELETE SET NULL;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row ADD COLUMN IF NOT EXISTS "divisionSnapshot" JSONB;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row ADD COLUMN IF NOT EXISTS "departmentSnapshot" JSONB;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row ADD COLUMN IF NOT EXISTS "validationError" TEXT DEFAULT NULL;`,
        { transaction: tx },
      );

      // cleanup enum
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row ALTER COLUMN "businessFunction" TYPE TEXT;`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `DROP TYPE IF EXISTS "enum_crr_gl_subhead_version_row_businessFunction";`,
        { transaction: tx },
      );

      // data migration and validation
      const [rows] = await queryInterface.sequelize.query(
        `SELECT id, "versionId", "businessFunction" AS "divisionShortname", "department" AS "departmentShortname" FROM public.crr_gl_subhead_version_row ORDER BY "versionId", id;`,
        { transaction: tx },
      );
      const invalidVersionIds = new Set<number>();

      for (const r of rows) {
        let isValid = true;
        let error: string | null = null;
        let divisionId: number | null = null;
        let departmentId: number | null = null;

        // check 1: department exists
        if (!r.departmentShortname) {
          isValid = false;
          error = 'Department should not be empty';
        } else {
          const depts = await queryInterface.sequelize.query(
            `SELECT id, "shortName", "divisionId" FROM public.department WHERE "shortName" = :name LIMIT 1;`,
            {
              transaction: tx,
              replacements: { name: r.departmentShortname },
              type: Sequelize.QueryTypes.SELECT,
            },
          );
          const dep = depts[0];
          if (!dep) {
            isValid = false;
            error =
              'There is no such Department. Please use only a Short Name of the Department and double-check the spelling';
          } else {
            departmentId = dep.id;
            if (dep.divisionId) {
              // check 2: division exists
              if (!r.divisionShortname) {
                isValid = false;
                error = 'Function should not be empty';
              } else {
                const divs = await queryInterface.sequelize.query(
                  `SELECT id, "shortName" FROM public.division WHERE "shortName" = :name LIMIT 1;`,
                  {
                    transaction: tx,
                    replacements: { name: r.divisionShortname },
                    type: Sequelize.QueryTypes.SELECT,
                  },
                );
                const div = divs[0];
                if (!div) {
                  isValid = false;
                  error =
                    'There is no such Function. Please use only a Short Name of the Function and double-check the spelling';
                } else if (dep.divisionId !== div.id) {
                  // check 3: department belongs to division
                  isValid = false;
                  error =
                    'This Department does not report to the stated Division';
                } else {
                  divisionId = div.id;
                }
              }
            } else {
              // check 4: if department has no division, then row should have no division shortname
              if (r.divisionShortname) {
                isValid = false;
                error = 'Function should be empty';
              }
            }
          }
        }

        // update version rows
        if (isValid) {
          await queryInterface.sequelize.query(
            `UPDATE public.crr_gl_subhead_version_row
                SET "divisionId" = :divisionId,
                    "departmentId" = :departmentId,
                    "divisionSnapshot" = :divisionSnapshot::jsonb,
                    "departmentSnapshot" = :departmentSnapshot::jsonb,
                    "validationError" = NULL
             WHERE id = :id;`,
            {
              transaction: tx,
              replacements: {
                id: r.id,
                divisionId,
                departmentId,
                divisionSnapshot: divisionId
                  ? JSON.stringify({
                      id: divisionId,
                      shortName: r.divisionShortname,
                    })
                  : null,
                departmentSnapshot: JSON.stringify({
                  id: departmentId,
                  shortName: r.departmentShortname,
                }),
              },
              type: Sequelize.QueryTypes.UPDATE,
            },
          );
        } else {
          invalidVersionIds.add(r.versionId);
          await queryInterface.sequelize.query(
            `UPDATE public.crr_gl_subhead_version_row SET "validationError" = :err WHERE id = :id;`,
            {
              transaction: tx,
              replacements: {
                id: r.id,
                err: error,
              },
              type: Sequelize.QueryTypes.UPDATE,
            },
          );
        }
      }
      // update versions
      if (invalidVersionIds.size) {
        await queryInterface.sequelize.query(
          `UPDATE public.crr_gl_subhead_version SET "isValidated" = false WHERE id IN (:ids);`,
          {
            transaction: tx,
            replacements: {
              ids: Array.from(invalidVersionIds).map(Number),
            },
            type: Sequelize.QueryTypes.UPDATE,
          },
        );
      }
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (tx) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version DROP COLUMN IF EXISTS "isValidated";`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row DROP COLUMN IF EXISTS "divisionId";`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row DROP COLUMN IF EXISTS "departmentId";`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row DROP COLUMN IF EXISTS "divisionSnapshot";`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row DROP COLUMN IF EXISTS "departmentSnapshot";`,
        { transaction: tx },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.crr_gl_subhead_version_row DROP COLUMN IF EXISTS "validationError";`,
        { transaction: tx },
      );
    });
  },
};
