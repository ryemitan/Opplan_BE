'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, _Sequelize) {
    await queryInterface.sequelize.transaction(async (t) => {
      // 1. Clean up objectives that do not have relation to departments or divisions, but have respective tier links
      await queryInterface.sequelize.query(
        `DELETE FROM public.objective o
        WHERE o."tierId" = 7
          AND NOT EXISTS (SELECT 1 FROM public.objectives_to_departments odep WHERE odep."objectiveId" = o.id)`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `DELETE FROM public.objective o
        WHERE o."tierId" = 6
          AND NOT EXISTS (SELECT 1 FROM public.objectives_to_divisions odiv WHERE odiv."objectiveId" = o.id)`,
        { transaction: t },
      );

      // 2. Create placeholder objectives for divisions
      await queryInterface.sequelize.query(
        `CREATE TEMP TABLE divisions_for_placeholders AS
        SELECT DISTINCT div.id AS division_id
        FROM   department dep
        JOIN   objectives_to_departments od ON od."departmentId" = dep.id
        JOIN   division div ON div.id = dep."divisionId"
        LEFT   JOIN objectives_to_divisions odiv ON odiv."divisionId" = div.id
        WHERE  odiv."divisionId" IS NULL;`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `CREATE TEMP TABLE map_div AS
        SELECT
          nextval('objective_id_seq') AS new_objective_id,
          division_id
        FROM divisions_for_placeholders;`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `INSERT INTO objective (id, "tierId", name)
        SELECT
          new_objective_id,
          6,
          '[MIGRATION] Placeholder Objective Tier 1.75 for div ' || division_id
        FROM map_div;`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `INSERT INTO objectives_to_divisions ("objectiveId", "divisionId")
        SELECT new_objective_id, division_id
        FROM map_div
        ON CONFLICT DO NOTHING;`,
        { transaction: t },
      );

      // 3. Insert placholder objective for Tier 1 (if needed)
      await queryInterface.sequelize.query(
        `INSERT INTO public.objective ("tierId", name)
        SELECT 5, '[MIGRATION] Placeholder Objective Tier 1'
        WHERE NOT EXISTS (SELECT id FROM public.objective WHERE "tierId" = 5);`,
        { transaction: t },
      );

      // 4. Build objectives hierarchy Tier2->Tier1.75
      await queryInterface.sequelize.query(
        `INSERT INTO public.objectives_edges ("parentId", "childId")
        SELECT DISTINCT
          obj_div."objectiveId" AS "parentId",
          obj_dep."objectiveId" AS "childId"
        FROM public.objectives_to_departments obj_dep
        JOIN public.department dep ON dep.id = obj_dep."departmentId"
        JOIN public.division  div ON div.id  = dep."divisionId"
        JOIN LATERAL (
          SELECT odiv."objectiveId"
          FROM public.objectives_to_divisions odiv
          JOIN public.objective o ON o.id = odiv."objectiveId"
          WHERE odiv."divisionId" = div.id
          ORDER BY o."createdAt" ASC
          LIMIT 1
        ) obj_div ON TRUE
        ON CONFLICT DO NOTHING
        `,
        { transaction: t },
      );

      // 5. Build objectives hierarchy Tier2->Tier1
      await queryInterface.sequelize.query(
        `INSERT INTO public.objectives_edges ("parentId", "childId")
        SELECT
          tier1.id AS "parentId",
          obj_dep."objectiveId" AS "childId"
        FROM public.objectives_to_departments obj_dep
        JOIN public.department dep ON dep.id = obj_dep."departmentId"
        CROSS JOIN LATERAL (SELECT id FROM public.objective WHERE "tierId" = 5 ORDER BY "createdAt" ASC LIMIT 1) tier1
        WHERE dep."divisionId" IS NULL
        ON CONFLICT DO NOTHING;`,
        { transaction: t },
      );

      // 6. Build objectives hierarchy Tier1.75->Tier1
      await queryInterface.sequelize.query(
        `INSERT INTO public.objectives_edges ("parentId", "childId")
        SELECT
          tier1.id AS "parentId",
          obj_div."objectiveId" AS "childId"
        FROM public.objectives_to_divisions obj_div
        CROSS JOIN LATERAL (SELECT id FROM public.objective WHERE "tierId" = 5 ORDER BY "createdAt" ASC LIMIT 1) tier1
        ON CONFLICT DO NOTHING;`,
        { transaction: t },
      );

      // Clean up temporary tables
      await queryInterface.sequelize.query(
        `DROP TABLE IF EXISTS divisions_for_placeholders, map_div;`,
        { transaction: t },
      );
    });
  },

  async down(_queryInterface, _Sequelize) {},
};
