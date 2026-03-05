import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `drop view if exists public.stu_all_data_line_chart;`,
    );
    await queryInterface.dropTable('stu_table_info');
    await queryInterface.createTable('stu_table_info', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      description: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      target_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      department: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      overdue: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    });
    await queryInterface.sequelize.query(`
        create or replace view public.stu_all_data_line_chart as (
      WITH total_data as (
      select tier_1, tier_2, tier_175, tier_3, year, step_status, email
    from stu_user_activities
  ), internal_data as (
      select tier_1, tier_2, tier_175, tier_3, year, step_status, email
    from stu_internal_activities
  ), external_data as (
      select tier_1, tier_2, tier_175, tier_3, year, step_status, email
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
  );`);
    await queryInterface.sequelize.query(
      `drop view if exists public.hd_all_data_line_chart;`,
    );
    await queryInterface.dropTable('hd_external_activities');
    await queryInterface.createTable('hd_external_activities', {
      year: {
        type: DataTypes.INTEGER,
      },
      status: {
        type: DataTypes.TEXT,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
      },
      department_id: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
      },
      step_status: {
        type: DataTypes.TEXT,
      },
    });
    await queryInterface.dropTable('hd_items_data');
    await queryInterface.createTable('hd_items_data', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      type: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      activities_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('hd_other_activities');
    await queryInterface.createTable('hd_other_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('hd_total_activities');
    await queryInterface.createTable('hd_total_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    });
    await queryInterface.sequelize.query(`
        CREATE OR REPLACE VIEW public.hd_all_data_line_chart as (
  with total_activities as (
    select 
      year,
      status,
      tier_1,
      tier_175,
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
      tier_175,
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
      tier_175,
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
);`);

    await queryInterface.sequelize.query(
      `drop view if exists public.md_all_data_line_chart;`,
    );
    await queryInterface.dropTable('md_external_activities');
    await queryInterface.createTable('md_external_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_other_activities');
    await queryInterface.createTable('md_other_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_total_activities');
    await queryInterface.createTable('md_total_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_table_info');
    await queryInterface.createTable('md_table_info', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      step_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      target_date: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      department_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      division_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_items_data');
    await queryInterface.createTable('md_items_data', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      type: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      activities_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    });
    await queryInterface.sequelize.query(
      `CREATE OR REPLACE VIEW public.md_all_data_line_chart as (
  with total_activities as (
    select 
      year,
      status,
      tier_1,
      tier_175,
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
      tier_175,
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
      tier_175,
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
);`,
    );

    await queryInterface.sequelize.query(
      `drop view if exists public.demo_dataset;`,
    );

    await queryInterface.sequelize.query(
      `drop view if exists public.user_div_dep_assignment_test;`,
    );

    await queryInterface.sequelize.query(
      `drop view if exists public.user_div_dep_assignment;`,
    );
    await queryInterface.sequelize.query(
      `drop view if exists public.user_role_assignment;`,
    );

    await queryInterface.sequelize.query(
      `CREATE OR REPLACE VIEW public.user_role_assignment
AS WITH assignment_row AS (
         SELECT DISTINCT u.id AS user_id,
            concat(u."firstName", ' ', u."lastName") AS full_name,
            jt."shortName" AS job_title_name,
            u.email,
            ur.role::character varying AS role,
            ra."entityId" AS entity_id,
            concat(upper("substring"(ra."entityType"::character varying::text, 1, 1)), lower("substring"(ra."entityType"::character varying::text, 2, length(ra."entityType"::character varying::text)))) AS entity_type,
                CASE
                    WHEN ra."entityType" = 'department'::"enum_role_assignment_entityType" THEN 1
                    WHEN ra."entityType" = 'division'::"enum_role_assignment_entityType" THEN 2
                    WHEN ra."entityType" = 'cluster'::"enum_role_assignment_entityType" THEN 3
                    ELSE NULL::integer
                END AS entity_type_id
           FROM "user" u
             JOIN user_role ur ON ur."userId" = u.id
             JOIN role_assignment ra ON ra."roleId" = ur.id
             JOIN job_title jt ON jt.id = u."jobTitleId"
             LEFT JOIN department d ON d.id = ra."entityId" AND ra."entityType" = 'department'::"enum_role_assignment_entityType"
             LEFT JOIN division dv ON dv.id = ra."entityId" AND ra."entityType" = 'division'::"enum_role_assignment_entityType"
             LEFT JOIN cluster c ON c.id = ra."entityId" AND ra."entityType" = 'cluster'::"enum_role_assignment_entityType"
          ORDER BY u.id, jt."shortName", u.email
        )
 SELECT user_id,
    full_name,
    job_title_name,
    email,
    role,
    array_agg(
        CASE
            WHEN entity_type_id = 1 THEN entity_id
            ELSE NULL::integer
        END ORDER BY entity_id) AS department_id,
    array_agg(
        CASE
            WHEN entity_type_id = 2 THEN entity_id
            ELSE NULL::integer
        END ORDER BY entity_id) AS division_id,
    array_agg(
        CASE
            WHEN entity_type_id = 3 THEN entity_id
            ELSE NULL::integer
        END ORDER BY entity_id) AS cluster_id
   FROM assignment_row
  GROUP BY user_id, full_name, job_title_name, email, role;`,
    );

    await queryInterface.sequelize.query(
      `CREATE OR REPLACE VIEW public.user_div_dep_assignment
AS WITH div_dep AS (
 \tSELECT dv.id AS division_id,
    d.id AS department_id
   FROM department d
     JOIN division dv ON d."divisionId" = dv.id
), users_data AS (
 SELECT DISTINCT u.user_id,
    concat(ur."firstName", ' ', ur."lastName") AS full_name,
    jt."shortName" AS job_title_name,
    u.email,
    d.division_id,
    d.department_id
   FROM user_role_assignment u
     JOIN "user" ur ON ur.id = u.user_id
     JOIN job_title jt ON jt.id = ur."jobTitleId"
     LEFT JOIN div_dep d ON d.division_id = any(u.division_id)
  WHERE u.role in ('managing_director', 'personal_assistant', 'division_administrator')
)
 SELECT user_id,
    full_name,
    job_title_name,
    email,
    division_id,
    array_agg(department_id ORDER BY users_data.department_id) AS department_id
   FROM users_data
  GROUP BY user_id, full_name, job_title_name, email, division_id;`,
    );
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `drop view if exists public.md_all_data_line_chart;`,
    );
    await queryInterface.dropTable('md_items_data');
    await queryInterface.createTable('md_items_data', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      type: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      activities_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_table_info');
    await queryInterface.createTable('md_table_info', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      step_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      target_date: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      department_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      division_name: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      rank: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_total_activities');
    await queryInterface.createTable('md_total_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_other_activities');
    await queryInterface.createTable('md_other_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      percentage: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('md_external_activities');
    await queryInterface.createTable('md_external_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      division_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      percentage: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      activities_count: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
    await queryInterface.sequelize.query(
      `CREATE OR REPLACE VIEW public.md_all_data_line_chart as (
  with total_activities as (
    select 
      year,
      status,
      tier_1,
      tier_175,
      tier_2,
      tier_3,
      email,
      department_id,
      step_status,
      percentage_status,
      0 as percentage,
      0 as total_count
    from md_total_activities
  ), other_activities as (
    select 
      year,
      status,
      tier_1,
      tier_175,
      tier_2,
      tier_3,
      email,
      department_id,
      step_status,
      percentage_status,
      percentage,
      total_count
    from md_other_activities 
  ), external_activities as (
    select 
      year,
      status,
      tier_1,
      tier_175,
      tier_2,
      tier_3,
      email,
      department_id,
      step_status,
      percentage_status,
      percentage,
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
);`,
    );
    await queryInterface.sequelize.query(
      `drop view if exists public.hd_all_data_line_chart;`,
    );
    await queryInterface.dropTable('hd_total_activities');
    await queryInterface.createTable('hd_total_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('hd_other_activities');
    await queryInterface.createTable('hd_other_activities', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      percentage: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
      step_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('hd_items_data');
    await queryInterface.createTable('hd_items_data', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      department_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      type: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      activities_status: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
    await queryInterface.dropTable('hd_external_activities');
    await queryInterface.createTable('hd_external_activities', {
      year: {
        type: DataTypes.INTEGER,
      },
      status: {
        type: DataTypes.TEXT,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      email: {
        type: DataTypes.TEXT,
      },
      department_id: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      percentage: {
        type: DataTypes.DECIMAL,
      },
      activities_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
      },
      step_status: {
        type: DataTypes.TEXT,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
      },
    });
    await queryInterface.sequelize.query(`
        CREATE OR REPLACE VIEW public.hd_all_data_line_chart as (
  with total_activities as (
    select 
      year,
      status,
      tier_1,
      tier_175,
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
      tier_175,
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
      tier_175,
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
);`);
    await queryInterface.sequelize.query(
      `drop view if exists public.stu_all_data_line_chart;`,
    );
    await queryInterface.dropTable('stu_table_info');
    await queryInterface.createTable('stu_table_info', {
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      tier_1: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_175: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_2: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      tier_3: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      email: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      description: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      target_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      department: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      overdue: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      rank: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },
    });
    await queryInterface.sequelize.query(`
        create or replace view public.stu_all_data_line_chart as (
      WITH total_data as (
      select tier_1, tier_2, tier_175, tier_3, year, step_status, email
    from stu_user_activities
  ), internal_data as (
      select tier_1, tier_2, tier_175, tier_3, year, step_status, email
    from stu_internal_activities
  ), external_data as (
      select tier_1, tier_2, tier_175, tier_3, year, step_status, email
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
  );`);
  },
};
