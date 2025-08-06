module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.org_structure_visibility_by_user AS
        WITH hd_data AS (
          SELECT DISTINCT unnest(user_role_assignment.department_id) AS entity_id,
            'department'::text AS entity_type,
            user_role_assignment.email
          FROM user_role_assignment
          WHERE (user_role_assignment.role::text = ANY (ARRAY['department_administrator'::character varying, 'head_of_department_or_management_unit'::character varying, 'personal_assistant'::character varying]::text[])) AND user_role_assignment.department_id IS NOT NULL
        ), div_data AS (
          SELECT DISTINCT user_div_dep_assignment.division_id AS entity_id,
            'division'::text AS entity_type,
            user_div_dep_assignment.email
          FROM user_div_dep_assignment
          WHERE user_div_dep_assignment.division_id IS NOT NULL
        ), div_dep_data AS (
          SELECT DISTINCT unnest(user_div_dep_assignment.department_id) AS entity_id,
            'department'::text AS entity_type,
            user_div_dep_assignment.email
          FROM user_div_dep_assignment
          WHERE user_div_dep_assignment.department_id IS NOT NULL
        ), cl_div_data AS (
          SELECT DISTINCT unnest(cluster_structural_coverage.division_id) AS entity_id,
            'division'::text AS entity_type,
            cluster_structural_coverage.email
          FROM cluster_structural_coverage
          WHERE cluster_structural_coverage.division_id IS NOT NULL
        ), cl_dep_data AS (
          SELECT DISTINCT unnest(cluster_structural_coverage.department_id) AS entity_id,
            'department'::text AS entity_type,
            cluster_structural_coverage.email
          FROM cluster_structural_coverage
          WHERE cluster_structural_coverage.department_id IS NOT NULL
        ), unioned AS (
          SELECT hd_data.entity_id,
            hd_data.entity_type,
            hd_data.email
          FROM hd_data
        UNION ALL
          SELECT div_data.entity_id,
            div_data.entity_type,
            div_data.email
          FROM div_data
        UNION ALL
          SELECT div_dep_data.entity_id,
            div_dep_data.entity_type,
            div_dep_data.email
          FROM div_dep_data
        UNION ALL
          SELECT cl_div_data.entity_id,
            cl_div_data.entity_type,
            cl_div_data.email
          FROM cl_div_data
        UNION ALL
          SELECT cl_dep_data.entity_id,
            cl_dep_data.entity_type,
            cl_dep_data.email
          FROM cl_dep_data
        )
        SELECT entity_id,
          entity_type,
          array_agg(DISTINCT email) AS emails
        FROM unioned
        GROUP BY entity_id, entity_type
        ORDER BY entity_type, entity_id;
    `);

    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_items_data;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_md_items_data AS
        WITH main_data AS (
          SELECT dashboard_items_data.id,
            dashboard_items_data.status,
            dashboard_items_data.title,
            dashboard_items_data.year,
            dashboard_items_data.entity_type,
            dashboard_items_data.entity_id,
            dashboard_items_data.division_id,
            dashboard_items_data.department_id,
            dashboard_items_data.object_id,
            dashboard_items_data.object_status,
            dashboard_items_data.type,
            dashboard_items_data.created_at,
            dashboard_items_data.updated_at,
            dashboard_items_data.tier_1,
            dashboard_items_data.tier_175,
            dashboard_items_data.tier_2,
            dashboard_items_data.tier_3,
            dashboard_items_data.opplan_id,
            dashboard_items_data.object_name,
            dashboard_items_data.object_budget,
            dashboard_items_data.step_count
          FROM dashboard_items_data
        )
        SELECT u.email,
          m.department_id,
          m.division_id,
          m.tier_1,
          m.tier_175,
          m.tier_2,
          m.tier_3,
          d."shortName" AS division_name,
          dp."shortName" AS department_name,
          m.object_name,
          CASE
              WHEN initcap(m.type) = 'Activity'::text THEN 'Key Activity'::text
              ELSE initcap(m.type)
          END AS type,
          CASE
              WHEN m.object_status = 'complete'::text THEN 'Completed'::text
              ELSE 'Incomplete'::text
          END AS status,
          a."createdAt"::date AS created_at,
          a."updatedAt"::date AS updated_at,
          sum(m.object_budget) AS object_budget,
          sum(m.step_count) AS step_count
        FROM main_data m
        JOIN user_div_dep_assignment u ON (m.department_id = ANY (u.department_id)) OR m.division_id = u.division_id
        JOIN division d ON d.id = u.division_id
        LEFT JOIN activity a ON a.id = m.object_id
        LEFT JOIN department dp ON dp.id = m.department_id
        GROUP BY u.email, m.department_id, m.division_id, m.tier_1, m.tier_175, m.tier_2, m.tier_3, d."shortName", dp."shortName", m.object_name, (
          CASE
              WHEN initcap(m.type) = 'Activity'::text THEN 'Key Activity'::text
              ELSE initcap(m.type)
          END), (
          CASE
              WHEN m.object_status = 'complete'::text THEN 'Completed'::text
              ELSE 'Incomplete'::text
          END), (a."createdAt"::date), (a."updatedAt"::date);
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_items_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.org_structure_visibility_by_user;
    `);
  },
};
