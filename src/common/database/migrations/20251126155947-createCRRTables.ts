import { ECRRSubcategoryVersionFunction } from '@common/enums/crr-subcategory-version-function.enum';
import { DataTypes } from 'sequelize';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('crr_domain', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: Sequelize.TEXT,
        allowNull: false,
        unique: true,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.createTable('crr_subcategory', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      domainId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'crr_domain',
          key: 'id',
        },
        onDelete: 'CASCADE',
        allowNull: false,
      },
      name: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.sequelize.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS crr_subcategory_domain_id_name_unique ON public.crr_subcategory ("domainId", name);`,
    );

    await queryInterface.createTable('crr_subcategory_version', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      subcategoryId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'crr_subcategory',
          key: 'id',
        },
        onDelete: 'CASCADE',
        allowNull: false,
      },
      versionNumber: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      createdBy: {
        type: Sequelize.INTEGER,
        references: {
          model: 'user',
          key: 'id',
        },
        onDelete: 'SET NULL',
        allowNull: true,
      },
      createdBySnapshot: {
        type: Sequelize.JSONB,
        defaultValue: Sequelize.literal(`'{}'::jsonb`),
        allowNull: false,
      },
      isDeleted: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      hash: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      hashVersion: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      // imported columns
      businessFunction: {
        type: DataTypes.ENUM(...Object.values(ECRRSubcategoryVersionFunction)),
        allowNull: false,
      },
      department: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      costDomain: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      costSubcategory: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      costItemName: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      vendorName: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      glAccount: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      costCenter: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      period: {
        type: Sequelize.DATEONLY,
        allowNull: false,
      },
      amount: {
        type: Sequelize.DECIMAL,
        allowNull: false,
      },
      currency: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      quantity: {
        type: Sequelize.DECIMAL,
        allowNull: false,
      },
      unitCost: {
        type: Sequelize.DECIMAL,
        allowNull: false,
      },
      budgetAmount: {
        type: Sequelize.DECIMAL,
        allowNull: false,
      },
      variance: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      sourceSystem: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      poNumber: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      assetId: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      licenseSku: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      projectId: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      notes: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
    });

    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS crr_subcategory_version_number_unique ON crr_subcategory_version("subcategoryId","versionNumber");
    `);
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS crr_subcategory_version_hash_unique ON crr_subcategory_version("subcategoryId", hash, "hashVersion")
      WHERE "isDeleted" = false;
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE crr_subcategory_version ADD CONSTRAINT crr_sv_version_pos CHECK ("versionNumber" >= 1);
    `);

    // upsert seeded data
    await queryInterface.bulkInsert('crr_domain', [
      { id: 1, name: 'Buildings and facilities' },
      { id: 2, name: 'Office Supplies' },
      { id: 3, name: 'Technology' },
      { id: 4, name: 'Personnel' },
      { id: 5, name: 'Professional Services' },
      { id: 6, name: 'Marketing & Comms' },
      { id: 7, name: 'Administration' },
      { id: 8, name: 'Procurement/Subcon' },
      { id: 9, name: 'Travel & Logistics' },
      { id: 10, name: 'Compliance' },
    ]);
    await queryInterface.sequelize.query(`
      SELECT setval(pg_get_serial_sequence('crr_domain','id'), (SELECT COALESCE(MAX(id),0) FROM crr_domain));
    `);

    await queryInterface.bulkInsert('crr_subcategory', [
      { id: 1, domainId: 1, name: 'Rent', description: 'TBD' },
      { id: 2, domainId: 1, name: 'Maintenance', description: 'TBD' },
      { id: 3, domainId: 1, name: 'Utilities', description: 'TBD' },
      { id: 4, domainId: 2, name: 'Stationery', description: 'TBD' },
      { id: 5, domainId: 2, name: 'Consumables', description: 'TBD' },
      { id: 6, domainId: 3, name: 'Hardware', description: 'TBD' },
      { id: 7, domainId: 3, name: 'Software', description: 'TBD' },
      { id: 8, domainId: 3, name: 'IT Services', description: 'TBD' },
      { id: 9, domainId: 4, name: 'Salaries', description: 'TBD' },
      { id: 10, domainId: 4, name: 'Benefits', description: 'TBD' },
      { id: 11, domainId: 4, name: 'Training', description: 'TBD' },
      { id: 12, domainId: 5, name: 'Consulting', description: 'TBD' },
      { id: 13, domainId: 5, name: 'Legal', description: 'TBD' },
      { id: 14, domainId: 5, name: 'Audit', description: 'TBD' },
      { id: 15, domainId: 6, name: 'Advertising', description: 'TBD' },
      { id: 16, domainId: 6, name: 'Events', description: 'TBD' },
      { id: 17, domainId: 7, name: 'General Overheads', description: 'TBD' },
      { id: 18, domainId: 8, name: 'Inventory', description: 'TBD' },
      { id: 19, domainId: 8, name: 'Subcontracts', description: 'TBD' },
      { id: 20, domainId: 9, name: 'Transport', description: 'TBD' },
      { id: 21, domainId: 9, name: 'Accommodation', description: 'TBD' },
      {
        id: 22,
        domainId: 10,
        name: 'Regulatory & Certifications',
        description: 'TBD',
      },
    ]);
    await queryInterface.sequelize.query(`
      SELECT setval(pg_get_serial_sequence('crr_subcategory','id'), (SELECT COALESCE(MAX(id),0) FROM crr_subcategory));
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('crr_subcategory_version');
    await queryInterface.dropTable('crr_subcategory');
    await queryInterface.dropTable('crr_domain');
    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS enum_crr_subcategory_version_businessFunction;`);
  },
};
