module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`CREATE OR REPLACE VIEW public.user_div_dep_assignment
AS WITH div_dep AS (
 SELECT dv.id AS division_id,
    d.id AS department_id
   FROM department d
     RIGHT JOIN division dv ON d."divisionId" = dv.id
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
  GROUP BY user_id, full_name, job_title_name, email, division_id;`);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`CREATE OR REPLACE VIEW public.user_div_dep_assignment
AS WITH div_dep AS (
         SELECT dv.id AS division_id,
            dv."shortName" AS division_name,
            d.id AS department_id,
            d."shortName" AS department_name
           FROM department d
             JOIN division dv ON d."divisionId" = dv.id
        ), users_data AS (
         SELECT DISTINCT u.user_id,
            concat(ur."firstName", ' ', ur."lastName") AS full_name,
            jt."shortName" AS job_title_name,
            u.email,
            u.entity_id AS division_id,
            COALESCE(d.division_name, u.name) AS division_name,
            d.department_id,
            d.department_name
           FROM user_role_assignment u
             JOIN "user" ur ON ur.id = u.user_id
             JOIN job_title jt ON jt.id = ur."jobTitleId"
             LEFT JOIN div_dep d ON d.division_id = u.entity_id
          WHERE (u.role::text = ANY (ARRAY['managing_director'::character varying::text, 'personal_assistant'::character varying::text, 'division_administrator'::character varying::text])) AND u.entity_type_id = 2
        )
 SELECT user_id,
    full_name,
    job_title_name,
    email,
    division_id,
    division_name,
    department_id,
    department_name
   FROM users_data;`);
  },
};
