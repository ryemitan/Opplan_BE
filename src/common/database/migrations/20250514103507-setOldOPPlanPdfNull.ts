import { MongoClient } from 'mongodb';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { ConfigService } from '@nestjs/config';
import { loadConfigMigration } from '@modules/app-config/configuration-loader';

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

    console.log('Update operationplan Done');
  },

  async down(queryInterface, Sequelize) {},
};
