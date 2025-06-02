module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize
      .query(`CREATE OR REPLACE VIEW public.hd_all_data_line_chart as (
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
      percentage_status,
      percentage,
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
      percentage_status,
      percentage,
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
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `drop view if exists public.hd_all_data_line_chart;`,
    );
  },
};
