module.exports = {
  async up(queryInterface, Sequelize) {
    // drop views
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.hd_all_data_line_chart;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.md_all_data_line_chart;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.stu_all_data_line_chart;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.cr_md_opplan_data;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.cr_md_items_data;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.cr_md_activities;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.cr_hd_opplan_data;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.cr_hd_items_data;`,
    );
    await queryInterface.sequelize.query(
      `DROP VIEW IF EXISTS public.cr_hd_activities;`,
    );

    // create new tier columns
    await queryInterface.sequelize.query(
      'ALTER TABLE public.ex_items_data DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.ex_items_data ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.ex_general_metrics DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.ex_general_metrics ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.ex_top_info DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.ex_top_info ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_external_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_external_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_items_data DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_items_data ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_other_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_other_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_top_info DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_top_info ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_total_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_total_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_table_info DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_table_info ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_table_info DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.hd_table_info ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_external_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_external_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_other_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_other_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_total_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_total_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_items_data DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_items_data ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_table_info DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_table_info ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_top_info DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.md_top_info ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_data DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_data ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false NOT NULL;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_items_data DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.dashboard_items_data ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false NOT NULL;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_external_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_external_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_internal_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_internal_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_user_activities DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_user_activities ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_table_info DROP COLUMN IF EXISTS tier_175;',
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE public.stu_table_info ADD COLUMN IF NOT EXISTS tier_25 boolean DEFAULT false;',
    );

    // recreate views
    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.hd_all_data_line_chart as (
        with total_activities as (
          select 
            year,
            status,
            tier_1,
            tier_25,
            tier_2,
            tier_3,
            email,
            department_id,
            step_status,
            0 as total_count
          from hd_total_activities
        ), other_activities as (
          select 
            year,
            status,
            tier_1,
            tier_25,
            tier_2,
            tier_3,
            email,
            department_id,
            step_status,
            total_count
          from hd_other_activities 
        ), external_activities as (
          select 
            year,
            status,
            tier_1,
            tier_25,
            tier_2,
            tier_3,
            email,
            department_id,
            step_status,
            total_count
          from hd_external_activities 
        )
        select * 
        from total_activities
        union all
        select * 
        from other_activities
        union all
        select * 
        from external_activities
      );
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.md_all_data_line_chart as (
        with total_activities as (
          select
            year,
            status,
            tier_1,
            tier_25,
            tier_2,
            tier_3,
            email,
            division_id,
            department_id,
            step_status,
            0 as total_count
          from md_total_activities
        ), other_activities as (
          select
            year,
            status,
            tier_1,
            tier_25,
            tier_2,
            tier_3,
            email,
            division_id,
            department_id,
            step_status,
            total_count
          from md_other_activities
        ), external_activities as (
          select
            year,
            status,
            tier_1,
            tier_25,
            tier_2,
            tier_3,
            email,
            division_id,
            department_id,
            step_status,
            total_count
          from md_external_activities
        )
        select *
        from total_activities
        union all
        select *
        from other_activities
        union all
        select *
        from external_activities
      );
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.stu_all_data_line_chart as (
        WITH total_data as (
          select tier_1, tier_2, tier_25, tier_3, year, step_status, email
          from stu_user_activities
        ), internal_data as (
          select tier_1, tier_2, tier_25, tier_3, year, step_status, email
          from stu_internal_activities
        ), external_data as (
          select tier_1, tier_2, tier_25, tier_3, year, step_status, email
          from stu_external_activities
        )
        select *
        from total_data
        union all
        select *
        from internal_data
        union all
        select *
        from external_data
      );
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_md_opplan_data AS
        WITH main_data AS (
              SELECT dashboard_data.id,
                  dashboard_data.created_at,
                  dashboard_data.status,
                  dashboard_data.title,
                  dashboard_data.year,
                  dashboard_data.entity_type,
                  dashboard_data.entity_id,
                  dashboard_data.division_id,
                  dashboard_data.department_id,
                  dashboard_data.activity_id,
                  dashboard_data.step_name,
                  dashboard_data.step_budget,
                  dashboard_data.step_status,
                  dashboard_data.manpower_ids,
                  dashboard_data.tier_1,
                  dashboard_data.tier_2,
                  dashboard_data.tier_25,
                  dashboard_data.tier_3,
                  dashboard_data.target_date,
                  dashboard_data.opplan_id,
                  dashboard_data.total_expenses,
                  dashboard_data.timeline
                FROM dashboard_data
              ), all_feedbacks AS (
              SELECT opr.id,
                  opr."isClosed" AS is_closed,
                  opr."documentId" AS opplan_id,
                  opr."reviewStage" AS stage,
                  rf."leftBy" AS left_by,
                  rf.content,
                  row_number() OVER (PARTITION BY opr."documentId" ORDER BY opr.id DESC) AS rn
                FROM operational_plan_review opr
                  LEFT JOIN review_feedback rf ON rf."reviewId" = opr.id
              ), latest_review AS (
              SELECT all_feedbacks.id,
                  all_feedbacks.is_closed,
                  all_feedbacks.opplan_id,
                  all_feedbacks.stage,
                  all_feedbacks.left_by,
                  all_feedbacks.content,
                  all_feedbacks.rn
                FROM all_feedbacks
                WHERE all_feedbacks.rn = 1
              )
      SELECT DISTINCT
          m.department_id,
          m.division_id,
          u.email,
          m.year AS opplan_year,
          d."shortName" AS division,
          dp."shortName" AS department,
          m.title AS opplan_title,
          m.entity_type AS opplan_type,
          m.total_expenses,
          lr.is_closed AS feedback_is_closed,
          lr.stage AS feedback_stage,
          lr.left_by AS feedback_left_by,
          lr.content AS feedback_description,
          sum(m.timeline) AS total_timeline_days,
          string_agg(DISTINCT dod.main_objective_name, ', '::text) AS main_objectives
        FROM main_data m
          JOIN user_div_dep_assignment u ON (m.department_id = ANY (u.department_id)) OR m.division_id = u.division_id
          JOIN division d ON d.id = m.division_id
          LEFT JOIN department dp ON dp.id = m.department_id
          LEFT JOIN dashboard_objective_data dod ON dod.opplan_id = m.opplan_id
          LEFT JOIN latest_review lr ON lr.opplan_id = m.opplan_id
        GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12,13;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_md_items_data
      AS WITH main_data AS (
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
                  dashboard_items_data.tier_2,
                  dashboard_items_data.tier_25,
                  dashboard_items_data.tier_3,
                  dashboard_items_data.opplan_id,
                  dashboard_items_data.object_name,
                  dashboard_items_data.object_budget,
                  dashboard_items_data.step_count
                FROM dashboard_items_data
              )
      SELECT
          m.department_id,
          m.division_id,
          u.email,
          m.tier_1,
          m.tier_2,
          m.tier_25,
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
          LEFT JOIN work_entity a ON a."typeId"=4 and a.id = m.object_id
          LEFT JOIN department dp ON dp.id = m.department_id
        GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12,13,14;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_md_activities
      AS WITH main_data AS (
              SELECT dashboard_data.id,
                  dashboard_data.created_at,
                  dashboard_data.status,
                  dashboard_data.title,
                  dashboard_data.year,
                  dashboard_data.entity_type,
                  dashboard_data.entity_id,
                  dashboard_data.division_id,
                  dashboard_data.department_id,
                  dashboard_data.activity_id,
                  dashboard_data.step_name,
                  dashboard_data.step_budget,
                  dashboard_data.step_status,
                  dashboard_data.manpower_ids,
                  dashboard_data.tier_1,
                  dashboard_data.tier_2,
                  dashboard_data.tier_25,
                  dashboard_data.tier_3,
                  dashboard_data.target_date,
                  dashboard_data.opplan_id,
                  dashboard_data.total_expenses,
                  dashboard_data.timeline
                FROM dashboard_data
              ), users_data AS (
              SELECT user_div_dep_assignment.email AS md_email,
                  user_div_dep_assignment.division_id,
                  unnest(user_div_dep_assignment.department_id) AS department_id
                FROM user_div_dep_assignment
              ), div_users AS (
              SELECT ud.md_email,
                  ud.division_id,
                  unnest(u_1.department_id) AS department_id,
                  u_1.user_id,
                  u_1.full_name AS manpower_name,
                  u_1.job_title_name AS manpower_job_title,
                  u_1.email AS manpower_email,
                  ur."isActive" AS manpower_is_active
                FROM users_data ud
                  JOIN user_role_assignment u_1 ON (ud.division_id = ANY (u_1.division_id)) OR (ud.department_id = ANY (u_1.department_id))
                  JOIN "user" ur ON ur.id = u_1.user_id
                WHERE u_1.role::text = 'standard_user'::text
                ORDER BY ud.division_id, ud.md_email
              )
      SELECT
        u.division_id,
        CASE
            WHEN m.department_id IS NOT NULL THEN u.department_id
            ELSE NULL::integer
        END AS department_id,
        u.md_email,
          m.tier_1,
          m.tier_2,
          m.tier_25,
          m.tier_3,
          d."shortName" AS department_name,
          dv."shortName" AS division_name,
          m.step_name AS activity_name,
              CASE
                  WHEN m.step_status = 'complete'::text THEN 'Completed'::text
                  ELSE 'Assigned'::text
              END AS activity_status,
          m.step_budget AS activity_budget,
          m.timeline AS activity_timeline,
          a.name AS parent_key_activity,
          u.manpower_name,
          u.manpower_email,
          u.manpower_job_title,
          u.manpower_is_active
        FROM main_data m
          JOIN div_users u ON (u.user_id = ANY (m.manpower_ids)) AND (u.department_id = m.department_id OR u.division_id = m.division_id)
          LEFT JOIN work_entity a ON a."typeId"=4 and a.id = m.activity_id
          JOIN division dv ON dv.id = m.division_id
          LEFT JOIN department d ON d.id = m.department_id;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_hd_opplan_data
      AS WITH main_data AS (
              SELECT dashboard_data.id,
                  dashboard_data.created_at,
                  dashboard_data.status,
                  dashboard_data.title,
                  dashboard_data.year,
                  dashboard_data.entity_type,
                  dashboard_data.entity_id,
                  dashboard_data.division_id,
                  dashboard_data.department_id,
                  dashboard_data.activity_id,
                  dashboard_data.step_name,
                  dashboard_data.step_budget,
                  dashboard_data.step_status,
                  dashboard_data.manpower_ids,
                  dashboard_data.tier_1,
                  dashboard_data.tier_2,
                  dashboard_data.tier_25,
                  dashboard_data.tier_3,
                  dashboard_data.target_date,
                  dashboard_data.opplan_id,
                  dashboard_data.total_expenses,
                  dashboard_data.timeline
                FROM dashboard_data
                WHERE dashboard_data.department_id IS NOT NULL OR dashboard_data.entity_type = 'Department'::text
              ), users_data AS (
              SELECT DISTINCT user_role_assignment.email,
                  user_role_assignment.department_id
                FROM user_role_assignment
                WHERE user_role_assignment.role::text = ANY (ARRAY['department_administrator'::character varying, 'head_of_department_or_management_unit'::character varying, 'personal_assistant'::character varying]::text[])
              ), all_feedbacks AS (
              SELECT opr.id,
                  opr."isClosed" AS is_closed,
                  opr."documentId" AS opplan_id,
                  opr."reviewStage" AS stage,
                  rf."leftBy" AS left_by,
                  rf.content,
                  row_number() OVER (PARTITION BY opr."documentId" ORDER BY opr.id DESC) AS rn
                FROM operational_plan_review opr
                  LEFT JOIN review_feedback rf ON rf."reviewId" = opr.id
              ), latest_review AS (
              SELECT all_feedbacks.id,
                  all_feedbacks.is_closed,
                  all_feedbacks.opplan_id,
                  all_feedbacks.stage,
                  all_feedbacks.left_by,
                  all_feedbacks.content,
                  all_feedbacks.rn
                FROM all_feedbacks
              )
      SELECT u.email,
          m.department_id,
          m.year AS opplan_year,
          dp."shortName" AS department,
          m.title AS opplan_title,
          m.entity_type AS opplan_type,
          m.total_expenses,
          lr.is_closed AS feedback_is_closed,
          lr.stage AS feedback_stage,
          lr.left_by AS feedback_left_by,
          lr.content AS feedback_description,
          sum(m.timeline) AS total_timeline_days,
          string_agg(DISTINCT dod.main_objective_name, ', '::text) AS main_objectives
        FROM main_data m
          JOIN users_data u ON m.department_id = ANY (u.department_id)
          LEFT JOIN department dp ON dp.id = m.department_id
          LEFT JOIN dashboard_objective_data dod ON dod.opplan_id = m.opplan_id
          LEFT JOIN latest_review lr ON lr.opplan_id = m.opplan_id
        GROUP BY 1,2,3,4,5,6,7,8,9,10,11;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_hd_items_data
      AS WITH main_data AS (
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
                  dashboard_items_data.tier_2,
                  dashboard_items_data.tier_25,
                  dashboard_items_data.tier_3,
                  dashboard_items_data.opplan_id,
                  dashboard_items_data.object_name,
                  dashboard_items_data.object_budget,
                  dashboard_items_data.step_count
                FROM dashboard_items_data
                WHERE dashboard_items_data.department_id IS NOT NULL OR dashboard_items_data.entity_type = 'Department'::text
              ), users_data AS (
              SELECT DISTINCT user_role_assignment.email,
                  user_role_assignment.department_id
                FROM user_role_assignment
                WHERE user_role_assignment.role::text = ANY (ARRAY['department_administrator'::character varying, 'head_of_department_or_management_unit'::character varying, 'personal_assistant'::character varying]::text[])
              )
      SELECT u.email,
          m.department_id,
          m.tier_1,
          m.tier_2,
          m.tier_25,
          m.tier_3,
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
          JOIN users_data u ON m.department_id = ANY (u.department_id)
          LEFT JOIN work_entity a ON a."typeId"=4 and a.id = m.object_id
          LEFT JOIN department dp ON dp.id = m.department_id
        GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_hd_activities
      AS WITH main_data AS (
              SELECT d_1.id,
                  d_1.created_at,
                  d_1.status,
                  d_1.title,
                  d_1.year,
                  d_1.entity_type,
                  d_1.entity_id,
                  d_1.division_id,
                  d_1.department_id,
                  d_1.activity_id,
                  d_1.step_name,
                  d_1.step_budget,
                  d_1.step_status,
                  d_1.manpower_ids,
                  d_1.tier_1,
                  d_1.tier_2,
                  d_1.tier_25,
                  d_1.tier_3,
                  d_1.target_date,
                  d_1.opplan_id,
                  d_1.total_expenses,
                  d_1.timeline
                FROM dashboard_data d_1
                WHERE d_1.department_id IS NOT NULL
              ), users_data AS (
              SELECT DISTINCT user_role_assignment.email AS hd_email,
                  unnest(user_role_assignment.department_id) AS department_id
                FROM user_role_assignment
                WHERE user_role_assignment.role::text = ANY (ARRAY['department_administrator'::character varying, 'head_of_department_or_management_unit'::character varying, 'personal_assistant'::character varying]::text[])
              ), depart_users AS (
              SELECT ud.hd_email,
                  ud.department_id,
                  u_1.user_id,
                  u_1.full_name AS manpower_name,
                  u_1.job_title_name AS manpower_job_title,
                  u_1.email AS manpower_email,
                  ur."isActive" AS manpower_is_active
                FROM users_data ud
                  JOIN user_role_assignment u_1 ON ud.department_id = ANY (u_1.department_id)
                  JOIN "user" ur ON ur.id = u_1.user_id
                WHERE u_1.role::text = 'standard_user'::text
                ORDER BY ud.department_id, ud.hd_email
              )
      SELECT
          m.department_id,
          u.hd_email,
          m.tier_1,
          m.tier_2,
          m.tier_25,
          m.tier_3,
          d."shortName" AS department_name,
          m.step_name AS activity_name,
              CASE
                  WHEN m.step_status = 'complete'::text THEN 'Completed'::text
                  ELSE 'Assigned'::text
              END AS activity_status,
          m.step_budget AS activity_budget,
          m.timeline AS activity_timeline,
          a.name AS parent_key_activity,
          u.manpower_name,
          u.manpower_email,
          u.manpower_job_title,
          u.manpower_is_active
        FROM main_data m
          JOIN depart_users u ON (u.user_id = ANY (m.manpower_ids)) AND m.department_id = u.department_id
          LEFT JOIN work_entity a ON a."typeId"=4 and a.id = m.activity_id
          JOIN department d ON d.id = m.department_id;
    `);
  },

  async down(queryInterface, Sequelize) {},
};
