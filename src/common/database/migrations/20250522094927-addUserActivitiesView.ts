module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`CREATE OR REPLACE VIEW public.user_activities
AS SELECT DISTINCT a.id AS activity_id,
    atop."operationPlanId" AS opplan_id,
    a."createdAt" AS created_date,
    a.name AS activity_name,
    a.type::character varying AS activity_type,
    a."responsibleDepartmentId" AS department_id,
    a."responsibleDivisionId" AS division_id,
    d."shortName" AS department_name,
    dv."shortName" AS division_name
   FROM activity a
     LEFT JOIN department d ON d.id = a."responsibleDepartmentId"
     LEFT JOIN division dv ON dv.id = a."responsibleDivisionId"
     LEFT JOIN activities_to_operation_plans atop ON a.id = atop."activityId"
  ORDER BY a.id;`);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `drop view if exists public.user_activities;`,
    );
  },
};
