/* eslint-disable @typescript-eslint/no-var-requires */
const { MongoClient } = require('mongodb');
const {
  AppConfigService,
} = require('../../../../dist/modules/app-config/app-config.service');
const { ConfigService } = require('@nestjs/config');
const {
  loadConfigMigration,
} = require('../../../../dist/modules/app-config/configuration-loader');

module.exports = {
  async up(queryInterface, Sequelize) {
    const configAws = await loadConfigMigration();

    const config = new AppConfigService(new ConfigService(configAws));

    const client = await MongoClient.connect(config.mongoConfig);
    const db = client.db();
    const result = await db
      .collection('operationplan')
      .updateMany(
        { pdfFilename: { $exists: true } },
        { $set: { pdfFilename: null } },
      );
  },

  async down(queryInterface, Sequelize) {},
};
