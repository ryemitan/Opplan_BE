import { ETimeSpentUnit } from '@modules/progress-reporting/enums/time-spent-unit';
import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('work_entity_step_info', 'timeSpentUnit', {
      type: DataTypes.ENUM(...Object.values(ETimeSpentUnit)),
      allowNull: true,
    });

    await queryInterface.bulkUpdate(
      'work_entity_step_info',
      { timeSpentUnit: ETimeSpentUnit.HR },
      {},
    );

    await queryInterface.changeColumn(
      'work_entity_step_info',
      'timeSpentUnit',
      {
        type: DataTypes.ENUM(...Object.values(ETimeSpentUnit)),
        allowNull: false,
      },
    );
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('work_entity_step_info', 'timeSpentUnit');
    await queryInterface.sequelize.query(
      `DROP TYPE IF EXISTS "enum_work_entity_step_info_timeSpentUnit";`,
    );
  },
};
