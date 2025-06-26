import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `drop view if exists public.stu_all_data_line_chart;`,
    );
    await queryInterface.dropTable('stu_external_activities');
    await queryInterface.createTable('stu_external_activities', {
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
      step_status: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      total_count: {
        type: DataTypes.BIGINT,
        allowNull: true,
      },

    });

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
    await queryInterface.dropTable('stu_external_activities');
    await queryInterface.createTable('stu_external_activities', {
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
      year: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      activities_count: {
        type: DataTypes.BIGINT,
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
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      percentage_status: {
        type: DataTypes.DECIMAL,
        allowNull: true,
      },
    });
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
};
