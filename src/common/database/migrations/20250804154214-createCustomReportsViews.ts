module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_user_details AS
      WITH user_info AS (
        SELECT u.id AS user_id,
          concat(u."firstName", ' ', u."lastName") AS "Full Name",
          u.email AS "Email",
          jt."shortName" AS "Job Title",
          u."isActive" AS "Is Active",
          u."createdAt"::date AS "User Created",
          u."updatedAt"::date AS "User Updated"
        FROM "user" u
        LEFT JOIN job_title jt ON jt.id = u."jobTitleId"
      ), main_assignment AS (
        SELECT u.user_id,
          u."Full Name",
          u."Email",
          u."Job Title",
          u."Is Active",
          u."User Created",
          u."User Updated",
          ur.role,
          unnest(ur.department_id) AS department_id,
          unnest(ur.division_id) AS division_id,
          unnest(ur.cluster_id) AS cluster_id
        FROM user_role_assignment ur
        JOIN user_info u ON ur.user_id = u.user_id
        WHERE ur.role::text = 'standard_user'::text
      ), additional_assignment AS (
        SELECT ur.user_id,
          NULL::text AS "Full Name",
          NULL::text AS "Email",
          NULL::text AS "Job Title",
          NULL::boolean AS "Is Active",
          NULL::date AS "User Created",
          NULL::date AS "User Updated",
          ur.role,
          unnest(ur.department_id) AS department_id,
          unnest(ur.division_id) AS division_id,
          unnest(ur.cluster_id) AS cluster_id
        FROM user_role_assignment ur
        WHERE ur.role::text <> 'standard_user'::text
      ), all_assignments AS (
        SELECT main_assignment.user_id,
          main_assignment."Full Name",
          main_assignment."Email",
          main_assignment."Job Title",
          main_assignment."Is Active",
          main_assignment."User Created",
          main_assignment."User Updated",
          main_assignment.role,
          main_assignment.department_id,
          main_assignment.division_id,
          main_assignment.cluster_id
        FROM main_assignment
      UNION ALL
        SELECT additional_assignment.user_id,
          additional_assignment."Full Name",
          additional_assignment."Email",
          additional_assignment."Job Title",
          additional_assignment."Is Active",
          additional_assignment."User Created",
          additional_assignment."User Updated",
          additional_assignment.role,
          additional_assignment.department_id,
          additional_assignment.division_id,
          additional_assignment.cluster_id
        FROM additional_assignment
      )
      SELECT COALESCE(a."Full Name", ui."Full Name") AS "Full Name",
        COALESCE(a."Email", ui."Email") AS "Email",
        COALESCE(a."Job Title", ui."Job Title") AS "Job Title",
        COALESCE(a."Is Active", ui."Is Active") AS "Is Active",
        COALESCE(a."User Created", ui."User Created") AS "User Created",
        COALESCE(a."User Updated", ui."User Updated") AS "User Updated",
        initcap(replace(a.role::text, '_'::text, ' '::text)) AS "Role",
        COALESCE(d."shortName", ''::text) AS "Department",
        COALESCE(div."shortName", ''::text) AS "Division",
        COALESCE(c."shortName", ''::text) AS "Cluster"
      FROM all_assignments a
      LEFT JOIN user_info ui ON ui.user_id = a.user_id
      LEFT JOIN department d ON d.id = a.department_id
      LEFT JOIN division div ON div.id = a.division_id
      LEFT JOIN cluster c ON c.id = a.cluster_id
      ORDER BY (COALESCE(a."Full Name", ui."Full Name")), (initcap(replace(a.role::text, '_'::text, ' '::text)));
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_org_hierarchy AS
      WITH unit_data AS (
        SELECT u.id,
          u."shortName" AS "Name",
          u."departmentId",
          u."divisionId",
          u."createdAt"::date AS "Unit Created",
          u."updatedAt"::date AS "Unit Updated",
          'Unit'::text AS "Type"
        FROM unit u
      ), dep_data AS (
        SELECT d.id AS dep_id,
          d."shortName" AS "Department Name",
          d."canHasAnOpPlan" AS "Department Can has an OpPlan",
          d."hasAnOpPlan" AS "Department Has an OpPlan",
          d."clusterId" AS dep_cluster_id,
          d."divisionId" AS dep_division_id,
          d."createdAt"::date AS "Department Created",
          d."updatedAt"::date AS "Department Updated"
        FROM department d
      ), div_data AS (
        SELECT dv.id AS div_id,
          dv."shortName" AS "Division Name",
          dv."canHasAnOpPlan" AS "Division Can has an OpPlan",
          dv."hasAnOpPlan" AS "Division Has an OpPlan",
          dv."clusterId" AS div_cluster_id,
          dv."createdAt"::date AS "Division Created",
          dv."updatedAt"::date AS "Division Updated"
          FROM division dv
      ), cl_data AS (
        SELECT c.id AS cl_id,
          c."shortName" AS "Cluster Name",
          c."createdAt"::date AS "Cluster Created",
          c."updatedAt"::date AS "Cluster Updated"
        FROM cluster c
      ), unit_hierarchy AS (
        SELECT u."Name" AS "Entity Name",
          u."Unit Created" AS "Entity Created",
          u."Unit Updated" AS "Entity Updated",
          'Unit'::text AS "Entity Type",
          cl."Cluster Name" AS "Cluster",
          dv."Division Name" AS "Division",
          dp."Department Name" AS "Department",
          dv."Division Can has an OpPlan",
          dv."Division Has an OpPlan",
          dv."Division Created",
          dv."Division Updated",
          dp."Department Can has an OpPlan",
          dp."Department Has an OpPlan",
          dp."Department Created",
          dp."Department Updated",
          cl."Cluster Created",
          cl."Cluster Updated"
        FROM unit_data u
        LEFT JOIN dep_data dp ON u."departmentId" = dp.dep_id
        LEFT JOIN div_data dv ON u."divisionId" = dv.div_id
        LEFT JOIN cl_data cl ON dv.div_cluster_id = cl.cl_id OR dp.dep_cluster_id = cl.cl_id
      ), dep_hierarchy AS (
        SELECT d."Department Name" AS "Entity Name",
          d."Department Created" AS "Entity Created",
          d."Department Updated" AS "Entity Updated",
          'Department'::text AS "Entity Type",
          cl."Cluster Name" AS "Cluster",
          dv."Division Name" AS "Division",
          NULL::text AS "Department",
          d."Department Can has an OpPlan",
          d."Department Has an OpPlan",
          d."Department Created",
          d."Department Updated",
          dv."Division Can has an OpPlan",
          dv."Division Has an OpPlan",
          dv."Division Created",
          dv."Division Updated",
          cl."Cluster Created",
          cl."Cluster Updated"
        FROM dep_data d
        LEFT JOIN div_data dv ON d.dep_division_id = dv.div_id
        LEFT JOIN cl_data cl ON d.dep_cluster_id = cl.cl_id
      ), div_hierarchy AS (
        SELECT dv."Division Name" AS "Entity Name",
          dv."Division Created" AS "Entity Created",
          dv."Division Updated" AS "Entity Updated",
          'Division'::text AS "Entity Type",
          cl."Cluster Name" AS "Cluster",
          NULL::text AS "Division",
          NULL::text AS "Department",
          false AS "Department Can has an OpPlan",
          false AS "Department Has an OpPlan",
          NULL::date AS "Department Created",
          NULL::date AS "Department Updated",
          dv."Division Can has an OpPlan",
          dv."Division Has an OpPlan",
          dv."Division Created",
          dv."Division Updated",
          cl."Cluster Created",
          cl."Cluster Updated"
        FROM div_data dv
        LEFT JOIN cl_data cl ON dv.div_cluster_id = cl.cl_id
      ), cl_hierarchy AS (
        SELECT c."Cluster Name" AS "Entity Name",
          c."Cluster Created" AS "Entity Created",
          c."Cluster Updated" AS "Entity Updated",
          'Cluster'::text AS "Entity Type",
          NULL::text AS "Cluster",
          NULL::text AS "Division",
          NULL::text AS "Department",
          false AS "Department Can has an OpPlan",
          false AS "Department Has an OpPlan",
          NULL::date AS "Department Created",
          NULL::date AS "Department Updated",
          false AS "Division Can has an OpPlan",
          false AS "Division Has an OpPlan",
          NULL::date AS "Division Created",
          NULL::date AS "Division Updated",
          c."Cluster Created",
          c."Cluster Updated"
        FROM cl_data c
      )
      SELECT unit_hierarchy."Entity Name",
        unit_hierarchy."Entity Created",
        unit_hierarchy."Entity Updated",
        unit_hierarchy."Entity Type",
        unit_hierarchy."Cluster",
        unit_hierarchy."Division",
        unit_hierarchy."Department",
        unit_hierarchy."Division Can has an OpPlan",
        unit_hierarchy."Division Has an OpPlan",
        unit_hierarchy."Division Created",
        unit_hierarchy."Division Updated",
        unit_hierarchy."Department Can has an OpPlan",
        unit_hierarchy."Department Has an OpPlan",
        unit_hierarchy."Department Created",
        unit_hierarchy."Department Updated",
        unit_hierarchy."Cluster Created",
        unit_hierarchy."Cluster Updated"
      FROM unit_hierarchy
      UNION ALL
      SELECT dep_hierarchy."Entity Name",
        dep_hierarchy."Entity Created",
        dep_hierarchy."Entity Updated",
        dep_hierarchy."Entity Type",
        dep_hierarchy."Cluster",
        dep_hierarchy."Division",
        dep_hierarchy."Department",
        dep_hierarchy."Department Can has an OpPlan" AS "Division Can has an OpPlan",
        dep_hierarchy."Department Has an OpPlan" AS "Division Has an OpPlan",
        dep_hierarchy."Department Created" AS "Division Created",
        dep_hierarchy."Department Updated" AS "Division Updated",
        dep_hierarchy."Division Can has an OpPlan" AS "Department Can has an OpPlan",
        dep_hierarchy."Division Has an OpPlan" AS "Department Has an OpPlan",
        dep_hierarchy."Division Created" AS "Department Created",
        dep_hierarchy."Division Updated" AS "Department Updated",
        dep_hierarchy."Cluster Created",
        dep_hierarchy."Cluster Updated"
      FROM dep_hierarchy
      UNION ALL
      SELECT div_hierarchy."Entity Name",
        div_hierarchy."Entity Created",
        div_hierarchy."Entity Updated",
        div_hierarchy."Entity Type",
        div_hierarchy."Cluster",
        div_hierarchy."Division",
        div_hierarchy."Department",
        div_hierarchy."Department Can has an OpPlan" AS "Division Can has an OpPlan",
        div_hierarchy."Department Has an OpPlan" AS "Division Has an OpPlan",
        div_hierarchy."Department Created" AS "Division Created",
        div_hierarchy."Department Updated" AS "Division Updated",
        div_hierarchy."Division Can has an OpPlan" AS "Department Can has an OpPlan",
        div_hierarchy."Division Has an OpPlan" AS "Department Has an OpPlan",
        div_hierarchy."Division Created" AS "Department Created",
        div_hierarchy."Division Updated" AS "Department Updated",
        div_hierarchy."Cluster Created",
        div_hierarchy."Cluster Updated"
      FROM div_hierarchy
      UNION ALL
      SELECT cl_hierarchy."Entity Name",
        cl_hierarchy."Entity Created",
        cl_hierarchy."Entity Updated",
        cl_hierarchy."Entity Type",
        cl_hierarchy."Cluster",
        cl_hierarchy."Division",
        cl_hierarchy."Department",
        cl_hierarchy."Department Can has an OpPlan" AS "Division Can has an OpPlan",
        cl_hierarchy."Department Has an OpPlan" AS "Division Has an OpPlan",
        cl_hierarchy."Department Created" AS "Division Created",
        cl_hierarchy."Department Updated" AS "Division Updated",
        cl_hierarchy."Division Can has an OpPlan" AS "Department Can has an OpPlan",
        cl_hierarchy."Division Has an OpPlan" AS "Department Has an OpPlan",
        cl_hierarchy."Division Created" AS "Department Created",
        cl_hierarchy."Division Updated" AS "Department Updated",
        cl_hierarchy."Cluster Created",
        cl_hierarchy."Cluster Updated"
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
        o.name AS "Objective Name",
        o.tier AS "Objective Tier",
        o.department AS "Objective Department",
        o.division AS "Objective Division",
        CASE
            WHEN parent.name IS NOT NULL THEN parent.name
            ELSE o.name
        END AS "Parent Objective Name",
        parent.tier AS "Parent Objective Tier",
        parent.department AS "Parent Objective Department",
        parent.division AS "Parent Objective Division",
        child.name AS "Child Objective Name",
        child.tier AS "Child Objective Tier",
        child.department AS "Child Objective Department",
        child.division AS "Child Objective Division"
      FROM enriched_objectives o
      LEFT JOIN objectives_edges oe ON oe."parentId" = o.id
      LEFT JOIN enriched_objectives child ON child.id = oe."childId"
      LEFT JOIN objectives_edges oe2 ON oe2."childId" = o.id
      LEFT JOIN enriched_objectives parent ON parent.id = oe2."parentId"
      ORDER BY o.division_id, child.name;
    `);

    await queryInterface.sequelize.query(`
      CREATE OR REPLACE VIEW public.cr_measures AS
      SELECT m."measureName" AS "Measure name",
        m.description AS "Measure description",
        tt.title AS "Target",
        tt."dataType" AS "Target Data Type",
        m."createdAt" AS "Created Date",
        m."updatedAt" AS "Updated Date"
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
      SELECT DISTINCT u.email,
        m.department_id,
        m.division_id,
        m.year AS "OpPlan Year",
        d."shortName" AS "Department",
        dp."shortName" AS "Division",
        m.title AS "OpPlan Title",
        m.entity_type AS "OpPlam Type",
        m.total_expenses AS "Total Expenses",
        lr.is_closed AS "Feedback is Closed",
        lr.stage AS "Feedback Stage",
        lr.left_by AS "Feedback Left by",
        lr.content AS "Feedback Description",
        sum(m.timeline) AS "Total timeline days",
        string_agg(DISTINCT dod.main_objective_name, ', '::text) AS "Main Objectives"
      FROM main_data m
      JOIN user_div_dep_assignment u ON (m.department_id = ANY (u.department_id)) OR m.division_id = u.division_id
      JOIN division d ON d.id = m.division_id
      LEFT JOIN department dp ON dp.id = m.department_id
      LEFT JOIN dashboard_objective_data dod ON dod.opplan_id = m.opplan_id
      LEFT JOIN latest_review lr ON lr.opplan_id = m.opplan_id
      GROUP BY u.email, m.department_id, m.division_id, m.year, d."shortName", dp."shortName", m.title, m.entity_type, m.total_expenses, lr.is_closed, lr.stage, lr.left_by, lr.content;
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
          u_1.full_name AS "Manpower Name",
          u_1.job_title_name AS "Manpower Job Title",
          u_1.email AS "Manpower Email",
          ur."isActive" AS "Manpower Is Active"
        FROM users_data ud
        JOIN user_role_assignment u_1 ON (ud.division_id = ANY (u_1.division_id)) OR (ud.department_id = ANY (u_1.department_id))
        JOIN "user" ur ON ur.id = u_1.user_id
        WHERE u_1.role::text = 'standard_user'::text
        ORDER BY ud.division_id, ud.md_email
      )
      SELECT u.division_id,
        CASE
          WHEN m.department_id IS NOT NULL THEN u.department_id
          ELSE NULL::integer
        END AS department_id,
        u.md_email,
        m.tier_1,
        m.tier_175,
        m.tier_2,
        m.tier_3,
        d."shortName" AS "Department Name",
        dv."shortName" AS "Division Name",
        m.step_name AS "Activity Name",
        CASE
          WHEN m.step_status = 'complete'::text THEN 'Completed'::text
          ELSE 'Assigned'::text
        END AS "Activity Status",
        m.step_budget AS "Activity Budget",
        m.timeline AS "Activity Timeline",
        a.name AS "Parent Key Activity",
        u."Manpower Name",
        u."Manpower Email",
        u."Manpower Job Title",
        u."Manpower Is Active"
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
        m.year AS "OpPlan Year",
        dp."shortName" AS "Department",
        m.title AS "OpPlan Title",
        m.entity_type AS "OpPlam Type",
        m.total_expenses AS "Total Expenses",
        lr.is_closed AS "Feedback is Closed",
        lr.stage AS "Feedback Stage",
        lr.left_by AS "Feedback Left by",
        lr.content AS "Feedback Description",
        sum(m.timeline) AS "Total timeline days",
        string_agg(DISTINCT dod.main_objective_name, ', '::text) AS "Main Objectives"
      FROM main_data m
      JOIN users_data u ON m.department_id = ANY (u.department_id)
      LEFT JOIN department dp ON dp.id = m.department_id
      LEFT JOIN dashboard_objective_data dod ON dod.opplan_id = m.opplan_id
      LEFT JOIN latest_review lr ON lr.opplan_id = m.opplan_id
      GROUP BY u.email, m.department_id, m.year, dp."shortName", m.title, m.entity_type, m.total_expenses, lr.is_closed, lr.stage, lr.left_by, lr.content;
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
        GROUP BY u.email, m.department_id, m.tier_1, m.tier_175, m.tier_2, m.tier_3, dp."shortName", m.object_name, (
          CASE
              WHEN initcap(m.type) = 'Activity'::text THEN 'Key Activity'::text
              ELSE initcap(m.type)
          END), (
          CASE
              WHEN m.object_status = 'complete'::text THEN 'Completed'::text
              ELSE 'Incomplete'::text
          END), (a."createdAt"::date), (a."updatedAt"::date);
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
          u_1.full_name AS "Manpower Name",
          u_1.job_title_name AS "Manpower Job Title",
          u_1.email AS "Manpower Email",
          ur."isActive" AS "Manpower Is Active"
        FROM users_data ud
        JOIN user_role_assignment u_1 ON ud.department_id = ANY (u_1.department_id)
        JOIN "user" ur ON ur.id = u_1.user_id
        WHERE u_1.role::text = 'standard_user'::text
        ORDER BY ud.department_id, ud.hd_email
      )
      SELECT m.department_id,
        u.hd_email,
        m.tier_1,
        m.tier_175,
        m.tier_2,
        m.tier_3,
        d."shortName" AS "Department Name",
        m.step_name AS "Activity Name",
        CASE
            WHEN m.step_status = 'complete'::text THEN 'Completed'::text
            ELSE 'Assigned'::text
        END AS "Activity Status",
        m.step_budget AS "Activity Budget",
        m.timeline AS "Activity Timeline",
        a.name AS "Parent Key Activity",
        u."Manpower Name",
        u."Manpower Email",
        u."Manpower Job Title",
        u."Manpower Is Active"
      FROM main_data m
      JOIN depart_users u ON (u.user_id = ANY (m.manpower_ids)) AND m.department_id = u.department_id
      LEFT JOIN activity a ON a.id = m.activity_id
      JOIN department d ON d.id = m.department_id;
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_user_details;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_org_hierarchy;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_objectives;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_measures;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_opplan_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_items_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_md_activities;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_opplan_data;
    `);
    await queryInterface.sequelize.query(`
      DROP VIEW IF EXISTS public.cr_hd_items_data;
    `);
  },
};
