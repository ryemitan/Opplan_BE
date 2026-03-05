'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, _Sequelize) {
    await queryInterface.sequelize.transaction(async (t) => {
      // 1. Identify objectives that are used by multiple departments/divisons
      await queryInterface.sequelize.query(
        `CREATE TEMP TABLE dup_dep_objectives AS
        WITH dup_rows AS (
          SELECT
            "objectiveId",
            "departmentId",
            row_number() OVER (PARTITION BY "objectiveId" ORDER BY "departmentId") AS rn
          FROM public.objectives_to_departments
        )
        SELECT * FROM dup_rows WHERE rn > 1;`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `CREATE TEMP TABLE dup_div_objectives AS
        WITH dup_rows AS (
          SELECT
            "objectiveId",
            "divisionId",
            row_number() OVER (PARTITION BY "objectiveId" ORDER BY "divisionId") AS rn
          FROM public.objectives_to_divisions
        )
        SELECT * FROM dup_rows WHERE rn > 1;`,
        { transaction: t },
      );

      // 2. Create objectives copies for departments/divisions
      await queryInterface.sequelize.query(
        `CREATE TEMP TABLE map_dep AS
          SELECT
            nextval('objective_id_seq')   AS new_objective_id,
            d."objectiveId"               AS old_objective_id,
            d."departmentId"              AS department_id,
            o."tierId"                    AS tier_id,
            o.name                        AS base_name
          FROM dup_dep_objectives d
          JOIN public.objective o ON o.id = d."objectiveId";`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `INSERT INTO public.objective (id, "tierId", name)
        SELECT
          new_objective_id,
          tier_id,
          '[MIGRATION] ' || base_name || ' [COPY for dep ' || department_id || ']'
        FROM map_dep;`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `CREATE TEMP TABLE map_div AS
          SELECT
            nextval('objective_id_seq')   AS new_objective_id,
            d."objectiveId"               AS old_objective_id,
            d."divisionId"                AS division_id,
            o."tierId"                    AS tier_id,
            o.name                        AS base_name
          FROM dup_div_objectives d
          JOIN public.objective o ON o.id = d."objectiveId";`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `INSERT INTO public.objective (id, "tierId", name)
        SELECT
          new_objective_id,
          tier_id,
          '[MIGRATION] ' || base_name || ' [COPY for div ' || division_id || ']'
        FROM map_div;`,
        { transaction: t },
      );

      // 3. Link new objectives to departments/divisions
      await queryInterface.sequelize.query(
        `UPDATE public.objectives_to_departments AS od
        SET "objectiveId" = m.new_objective_id
        FROM map_dep m
        WHERE od."objectiveId" = m.old_objective_id
          AND od."departmentId" = m.department_id;`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `UPDATE public.objectives_to_divisions AS od
        SET "objectiveId" = m.new_objective_id
        FROM map_div m
        WHERE od."objectiveId" = m.old_objective_id
          AND od."divisionId" = m.division_id;`,
        { transaction: t },
      );

      // 4, Clean up temporary tables
      await queryInterface.sequelize.query(
        `DROP TABLE IF EXISTS dup_dep_objectives, dup_div_objectives, map_dep, map_div;`,
        { transaction: t },
      );

      // 5. Change unique name constraint
      await queryInterface.sequelize.query(
        `ALTER TABLE public.objective
        DROP CONSTRAINT IF EXISTS objective_name_key;`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS objective_name_t1_unique ON public.objective (name) WHERE "tierId" = 5;`,
        { transaction: t },
      );

      // 6. Add unique constraints on objective in relation tables
      await queryInterface.sequelize.query(
        `ALTER TABLE public.objectives_to_departments
        ADD CONSTRAINT objectives_to_departments_obj_unique UNIQUE ("objectiveId");`,
        { transaction: t },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE public.objectives_to_divisions
        ADD CONSTRAINT objectives_to_divisions_obj_unique UNIQUE ("objectiveId");`,
        { transaction: t },
      );
    });
  },

  async down(_queryInterface, _Sequelize) {},
};
