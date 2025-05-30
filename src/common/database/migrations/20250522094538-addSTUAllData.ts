module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`create or replace view public.stu_all_data_line_chart as (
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

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `drop view if exists public.stu_all_data_line_chart;`,
    );
  },
};
