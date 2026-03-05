module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_activities;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_items_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_opplan_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_activities;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_items_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_opplan_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_measures;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_objectives;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_org_hierarchy;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_user_details;
    `);
    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_user_details AS
        WITH user_info AS (
          SELECT u.id AS user_id,
            concat(u."firstName", ' ', u."lastName") AS full_name,
            u.email,
            jt."shortName" AS job_title,
            u."isActive" AS is_active,
            u."createdAt"::date AS user_created,
            u."updatedAt"::date AS user_updated
          FROM "user" u
          LEFT JOIN job_title jt ON jt.id = u."jobTitleId"
        ), main_assignment AS (
          SELECT u.user_id,
            u.full_name,
            u.email,
            u.job_title,
            u.is_active,
            u.user_created,
            u.user_updated,
            ur.role,
            unnest(ur.department_id) AS department_id,
            unnest(ur.division_id) AS division_id,
            unnest(ur.cluster_id) AS cluster_id
          FROM user_role_assignment ur
          JOIN user_info u ON ur.user_id = u.user_id
          WHERE ur.role::text = 'standard_user'::text
        ), additional_assignment AS (
          SELECT ur.user_id,
            NULL::text AS full_name,
            NULL::text AS email,
            NULL::text AS job_title,
            NULL::boolean AS is_active,
            NULL::date AS user_created,
            NULL::date AS user_updated,
            ur.role,
            unnest(ur.department_id) AS department_id,
            unnest(ur.division_id) AS division_id,
            unnest(ur.cluster_id) AS cluster_id
          FROM user_role_assignment ur
          WHERE ur.role::text <> 'standard_user'::text
        ), all_assignments AS (
          SELECT main_assignment.user_id,
            main_assignment.full_name,
            main_assignment.email,
            main_assignment.job_title,
            main_assignment.is_active,
            main_assignment.user_created,
            main_assignment.user_updated,
            main_assignment.role,
            main_assignment.department_id,
            main_assignment.division_id,
            main_assignment.cluster_id
          FROM main_assignment
        UNION ALL
          SELECT additional_assignment.user_id,
            additional_assignment.full_name,
            additional_assignment.email,
            additional_assignment.job_title,
            additional_assignment.is_active,
            additional_assignment.user_created,
            additional_assignment.user_updated,
            additional_assignment.role,
            additional_assignment.department_id,
            additional_assignment.division_id,
            additional_assignment.cluster_id
          FROM additional_assignment
        )
        SELECT COALESCE(a.full_name, ui.full_name) AS full_name,
          COALESCE(a.email, ui.email) AS email,
          COALESCE(a.job_title, ui.job_title) AS job_title,
          COALESCE(a.is_active, ui.is_active) AS is_active,
          COALESCE(a.user_created, ui.user_created) AS user_created,
          COALESCE(a.user_updated, ui.user_updated) AS user_updated,
          initcap(replace(a.role::text, '_'::text, ' '::text)) AS role,
          COALESCE(d."shortName", ''::text) AS department,
          COALESCE(div."shortName", ''::text) AS division,
          COALESCE(c."shortName", ''::text) AS cluster
        FROM all_assignments a
        LEFT JOIN user_info ui ON ui.user_id = a.user_id
        LEFT JOIN department d ON d.id = a.department_id
        LEFT JOIN division div ON div.id = a.division_id
        LEFT JOIN cluster c ON c.id = a.cluster_id
        ORDER BY (COALESCE(a.full_name, ui.full_name)), (initcap(replace(a.role::text, '_'::text, ' '::text)));
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_org_hierarchy AS
        WITH unit_data AS (
          SELECT u.id,
            u."shortName" AS name,
            u."departmentId",
            u."divisionId",
            u."createdAt"::date AS unit_created,
            u."updatedAt"::date AS unit_updated,
            'Unit'::text AS type
          FROM unit u
        ), dep_data AS (
          SELECT d.id AS dep_id,
            d."shortName" AS department_name,
            d."canHasAnOpPlan" AS department_can_has_an_opplan,
            d."hasAnOpPlan" AS department_has_an_opplan,
            d."clusterId" AS dep_cluster_id,
            d."divisionId" AS dep_division_id,
            d."createdAt"::date AS department_created,
            d."updatedAt"::date AS department_updated
          FROM department d
        ), div_data AS (
          SELECT dv.id AS div_id,
            dv."shortName" AS division_name,
            dv."canHasAnOpPlan" AS division_can_has_an_opplan,
            dv."hasAnOpPlan" AS division_has_an_opplan,
            dv."clusterId" AS div_cluster_id,
            dv."createdAt"::date AS division_created,
            dv."updatedAt"::date AS division_updated
          FROM division dv
        ), cl_data AS (
          SELECT c.id AS cl_id,
            c."shortName" AS cluster_name,
            c."createdAt"::date AS cluster_created,
            c."updatedAt"::date AS cluster_updated
          FROM cluster c
        ), unit_hierarchy AS (
          SELECT u.name AS entity_name,
            u.unit_created AS entity_created,
            u.unit_updated AS entity_updated,
            'Unit'::text AS entity_type,
            cl.cluster_name AS cluster,
            dv.division_name AS division,
            dp.department_name AS department,
            dv.division_can_has_an_opplan,
            dv.division_has_an_opplan,
            dv.division_created,
            dv.division_updated,
            dp.department_can_has_an_opplan,
            dp.department_has_an_opplan,
            dp.department_created,
            dp.department_updated,
            cl.cluster_created,
            cl.cluster_updated
          FROM unit_data u
          LEFT JOIN dep_data dp ON u."departmentId" = dp.dep_id
          LEFT JOIN div_data dv ON u."divisionId" = dv.div_id
          LEFT JOIN cl_data cl ON dv.div_cluster_id = cl.cl_id OR dp.dep_cluster_id = cl.cl_id
        ), dep_hierarchy AS (
          SELECT d.department_name AS entity_name,
            d.department_created AS entity_created,
            d.department_updated AS entity_updated,
            'Department'::text AS entity_type,
            cl.cluster_name AS cluster,
            dv.division_name AS division,
            NULL::text AS department,
            d.department_can_has_an_opplan,
            d.department_has_an_opplan,
            d.department_created,
            d.department_updated,
            dv.division_can_has_an_opplan,
            dv.division_has_an_opplan,
            dv.division_created,
            dv.division_updated,
            cl.cluster_created,
            cl.cluster_updated
          FROM dep_data d
          LEFT JOIN div_data dv ON d.dep_division_id = dv.div_id
          LEFT JOIN cl_data cl ON d.dep_cluster_id = cl.cl_id
        ), div_hierarchy AS (
          SELECT dv.division_name AS entity_name,
            dv.division_created AS entity_created,
            dv.division_updated AS entity_updated,
            'Division'::text AS entity_type,
            cl.cluster_name AS cluster,
            NULL::text AS division,
            NULL::text AS department,
            false AS department_can_has_an_opplan,
            false AS department_has_an_opplan,
            NULL::date AS department_created,
            NULL::date AS department_updated,
            dv.division_can_has_an_opplan,
            dv.division_has_an_opplan,
            dv.division_created,
            dv.division_updated,
            cl.cluster_created,
            cl.cluster_updated
          FROM div_data dv
          LEFT JOIN cl_data cl ON dv.div_cluster_id = cl.cl_id
        ), cl_hierarchy AS (
          SELECT c.cluster_name AS entity_name,
            c.cluster_created AS entity_created,
            c.cluster_updated AS entity_updated,
            'Cluster'::text AS entity_type,
            NULL::text AS cluster,
            NULL::text AS division,
            NULL::text AS department,
            false AS department_can_has_an_opplan,
            false AS department_has_an_opplan,
            NULL::date AS department_created,
            NULL::date AS department_updated,
            false AS division_can_has_an_opplan,
            false AS division_has_an_opplan,
            NULL::date AS division_created,
            NULL::date AS division_updated,
            c.cluster_created,
            c.cluster_updated
          FROM cl_data c
        )
        SELECT unit_hierarchy.entity_name,
          unit_hierarchy.entity_created,
          unit_hierarchy.entity_updated,
          unit_hierarchy.entity_type,
          unit_hierarchy.cluster,
          unit_hierarchy.division,
          unit_hierarchy.department,
          unit_hierarchy.division_can_has_an_opplan,
          unit_hierarchy.division_has_an_opplan,
          unit_hierarchy.division_created,
          unit_hierarchy.division_updated,
          unit_hierarchy.department_can_has_an_opplan,
          unit_hierarchy.department_has_an_opplan,
          unit_hierarchy.department_created,
          unit_hierarchy.department_updated,
          unit_hierarchy.cluster_created,
          unit_hierarchy.cluster_updated
        FROM unit_hierarchy
      UNION ALL
        SELECT dep_hierarchy.entity_name,
          dep_hierarchy.entity_created,
          dep_hierarchy.entity_updated,
          dep_hierarchy.entity_type,
          dep_hierarchy.cluster,
          dep_hierarchy.division,
          dep_hierarchy.department,
          dep_hierarchy.department_can_has_an_opplan AS division_can_has_an_opplan,
          dep_hierarchy.department_has_an_opplan AS division_has_an_opplan,
          dep_hierarchy.department_created AS division_created,
          dep_hierarchy.department_updated AS division_updated,
          dep_hierarchy.division_can_has_an_opplan AS department_can_has_an_opplan,
          dep_hierarchy.division_has_an_opplan AS department_has_an_opplan,
          dep_hierarchy.division_created AS department_created,
          dep_hierarchy.division_updated AS department_updated,
          dep_hierarchy.cluster_created,
          dep_hierarchy.cluster_updated
        FROM dep_hierarchy
      UNION ALL
        SELECT div_hierarchy.entity_name,
          div_hierarchy.entity_created,
          div_hierarchy.entity_updated,
          div_hierarchy.entity_type,
          div_hierarchy.cluster,
          div_hierarchy.division,
          div_hierarchy.department,
          div_hierarchy.department_can_has_an_opplan AS division_can_has_an_opplan,
          div_hierarchy.department_has_an_opplan AS division_has_an_opplan,
          div_hierarchy.department_created AS division_created,
          div_hierarchy.department_updated AS division_updated,
          div_hierarchy.division_can_has_an_opplan AS department_can_has_an_opplan,
          div_hierarchy.division_has_an_opplan AS department_has_an_opplan,
          div_hierarchy.division_created AS department_created,
          div_hierarchy.division_updated AS department_updated,
          div_hierarchy.cluster_created,
          div_hierarchy.cluster_updated
        FROM div_hierarchy
      UNION ALL
        SELECT cl_hierarchy.entity_name,
          cl_hierarchy.entity_created,
          cl_hierarchy.entity_updated,
          cl_hierarchy.entity_type,
          cl_hierarchy.cluster,
          cl_hierarchy.division,
          cl_hierarchy.department,
          cl_hierarchy.department_can_has_an_opplan AS division_can_has_an_opplan,
          cl_hierarchy.department_has_an_opplan AS division_has_an_opplan,
          cl_hierarchy.department_created AS division_created,
          cl_hierarchy.department_updated AS division_updated,
          cl_hierarchy.division_can_has_an_opplan AS department_can_has_an_opplan,
          cl_hierarchy.division_has_an_opplan AS department_has_an_opplan,
          cl_hierarchy.division_created AS department_created,
          cl_hierarchy.division_updated AS department_updated,
          cl_hierarchy.cluster_created,
          cl_hierarchy.cluster_updated
        FROM cl_hierarchy;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_objectives AS
        WITH enriched_objectives AS (
          SELECT o_1.id,
            o_1.name,
            al.title AS tier,
            d."shortName" AS department,
            div."shortName" AS division,
            d.id AS department_id,
            div.id AS division_id
          FROM objective o_1
          JOIN assessment_level al ON al.id = o_1."tierId"
          LEFT JOIN objectives_to_departments otd ON otd."objectiveId" = o_1.id
          LEFT JOIN objectives_to_divisions otdiv ON otdiv."objectiveId" = o_1.id
          LEFT JOIN department d ON d.id = otd."departmentId"
          LEFT JOIN division div ON div.id = otdiv."divisionId"
        )
        SELECT o.department_id,
          o.division_id,
          o.name AS objective_name,
          o.tier AS objective_tier,
          o.department AS objective_department,
          o.division AS objective_division,
          CASE
              WHEN parent.name IS NOT NULL THEN parent.name
              ELSE o.name
          END AS parent_objective_name,
          parent.tier AS parent_objective_tier,
          parent.department AS parent_objective_department,
          parent.division AS parent_objective_division,
          child.name AS child_objective_name,
          child.tier AS child_objective_tier,
          child.department AS child_objective_department,
          child.division AS child_objective_division
        FROM enriched_objectives o
        LEFT JOIN objectives_edges oe ON oe."parentId" = o.id
        LEFT JOIN enriched_objectives child ON child.id = oe."childId"
        LEFT JOIN objectives_edges oe2 ON oe2."childId" = o.id
        LEFT JOIN enriched_objectives parent ON parent.id = oe2."parentId"
        ORDER BY o.division_id, child.name;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_measures AS
        SELECT m."measureName" AS measure_name,
          m.description AS measure_description,
          tt.title AS target,
          tt."dataType" AS target_data_type,
          m."createdAt" AS created_date,
          m."updatedAt" AS updated_date
        FROM measure m
        LEFT JOIN target_type tt ON tt.id = m."targetTypeId";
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
            dashboard_data.tier_175,
            dashboard_data.tier_2,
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
        SELECT 
          m.department_id,
          m.division_id,
          u.email,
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
        GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12,13,14;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_md_activities AS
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
            dashboard_data.tier_175,
            dashboard_data.tier_2,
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
          m.tier_175,
          m.tier_2,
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
        LEFT JOIN activity a ON a.id = m.activity_id
        JOIN division dv ON dv.id = m.division_id
        LEFT JOIN department d ON d.id = m.department_id;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_hd_opplan_data AS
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
            dashboard_data.tier_175,
            dashboard_data.tier_2,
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
      CREATE OR REPLACE VIEW public.cr_hd_items_data AS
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
          m.tier_175,
          m.tier_2,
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
        LEFT JOIN activity a ON a.id = m.object_id
        LEFT JOIN department dp ON dp.id = m.department_id
        GROUP BY 1,2,3,4,5,6,7,8,9,10,11,12;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_hd_activities AS
        WITH main_data AS (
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
            d_1.tier_175,
            d_1.tier_2,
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
          m.tier_175,
          m.tier_2,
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
        LEFT JOIN activity a ON a.id = m.activity_id
        JOIN department d ON d.id = m.department_id;
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_activities;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_items_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_opplan_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_activities;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_items_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_opplan_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_measures;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_objectives;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_org_hierarchy;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_user_details;
    `);
  },
};
