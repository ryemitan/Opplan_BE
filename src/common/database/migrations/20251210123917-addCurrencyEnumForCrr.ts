import { ECrrSupportedCurrencies } from '@modules/crr/constants/crr-supported-currencies.enum';
import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('crr_gl_subhead_version_row');
    await queryInterface.bulkDelete('crr_gl_subhead_version');
    await queryInterface.changeColumn(
      'crr_gl_subhead_version_row',
      'currency',
      {
        type: DataTypes.ENUM(...Object.values(ECrrSupportedCurrencies)),
        allowNull: false,
      },
    );
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn(
      'crr_gl_subhead_version_row',
      'currency',
      {
        type: Sequelize.TEXT,
        allowNull: false,
      },
    );
    await queryInterface.sequelize.query(
      `DROP TYPE IF EXISTS enum_crr_gl_subhead_version_row_currency;`,
    );
  },
};
