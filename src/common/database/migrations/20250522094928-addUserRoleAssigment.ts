module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`CREATE OR REPLACE VIEW public.user_role_assignment
AS SELECT DISTINCT u.id AS user_id,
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
        END AS entity_type_id,
        CASE
            WHEN ra."entityType" = 'department'::"enum_role_assignment_entityType" THEN d."shortName"
            WHEN ra."entityType" = 'division'::"enum_role_assignment_entityType" THEN dv."shortName"
            WHEN ra."entityType" = 'cluster'::"enum_role_assignment_entityType" THEN c."shortName"
            ELSE 'Unknown'::text
        END AS name
   FROM "user" u
     JOIN user_role ur ON ur."userId" = u.id
     JOIN role_assignment ra ON ra."roleId" = ur.id
     JOIN job_title jt ON jt.id = u."jobTitleId"
     LEFT JOIN department d ON d.id = ra."entityId" AND ra."entityType" = 'department'::"enum_role_assignment_entityType"
     LEFT JOIN division dv ON dv.id = ra."entityId" AND ra."entityType" = 'division'::"enum_role_assignment_entityType"
     LEFT JOIN cluster c ON c.id = ra."entityId" AND ra."entityType" = 'cluster'::"enum_role_assignment_entityType"
  ORDER BY u.id, jt."shortName", u.email;`);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `drop view if exists public.user_role_assignment;`,
    );
  },
};
