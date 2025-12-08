import { ECRRGlSubheadVersionFunction } from '@common/enums/crr-subcategory-version-function.enum';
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

    await queryInterface.createTable('crr_gl_subhead', {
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
      name: {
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

    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS crr_gl_subhead_subcategory_id_name_unique ON public.crr_gl_subhead ("subcategoryId", name);
    `);

    await queryInterface.createTable('crr_gl_subhead_version', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      glSubheadId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'crr_gl_subhead',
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
      fileName: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      uploadBatchId: {
        type: Sequelize.INTEGER,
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

    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS crr_gl_subhead_version_number_unique ON crr_gl_subhead_version("glSubheadId","versionNumber");
    `);
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS crr_gl_subhead_version_hash_unique ON crr_gl_subhead_version("glSubheadId", hash, "hashVersion")
      WHERE "isDeleted" = false;
    `);
    await queryInterface.sequelize.query(`
      ALTER TABLE crr_gl_subhead_version ADD CONSTRAINT crr_gsv_version_pos CHECK ("versionNumber" >= 1);
    `);

    await queryInterface.createTable('crr_gl_subhead_version_row', {
      id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        primaryKey: true,
        autoIncrement: true,
      },
      versionId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'crr_gl_subhead_version',
          key: 'id',
        },
        onDelete: 'CASCADE',
        allowNull: false,
      },

      // imported columns
      recordId: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      businessFunction: {
        type: DataTypes.ENUM(...Object.values(ECRRGlSubheadVersionFunction)),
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

    // upsert seeded data
    await queryInterface.bulkInsert('crr_domain', [
      { id: 1, name: 'Marketing & Comms' },
      { id: 2, name: 'Professional Services' },
      { id: 3, name: 'Administration' },
      { id: 4, name: 'Technology' },
      { id: 5, name: 'Compliance' },
      { id: 6, name: 'Buildings and facilities' },
      { id: 7, name: 'Personnel' },
      { id: 8, name: 'Office Supplies' },
      { id: 9, name: 'Travel & Logistics' },
    ]);
    await queryInterface.sequelize.query(`
      SELECT setval(pg_get_serial_sequence('crr_domain','id'), (SELECT COALESCE(MAX(id),0) FROM crr_domain));
    `);

    await queryInterface.bulkInsert('crr_subcategory', [
      { id: 1, domainId: 1, name: 'Advertising, Events' },
      { id: 2, domainId: 2, name: 'Consulting, Legal, Audit' },
      { id: 3, domainId: 3, name: 'General Overheads' },
      { id: 4, domainId: 4, name: 'Hardware, Software, IT Services' },
      { id: 5, domainId: 5, name: 'Regulatory & Certifications' },
      { id: 6, domainId: 6, name: 'Rent, Maintenance, Utilities' },
      { id: 7, domainId: 7, name: 'Salaries, Benefits, Training' },
      { id: 8, domainId: 8, name: 'Stationery, Consumables' },
      { id: 9, domainId: 9, name: 'Transport, Accommodation' },
    ]);
    await queryInterface.sequelize.query(`
      SELECT setval(pg_get_serial_sequence('crr_subcategory','id'), (SELECT COALESCE(MAX(id),0) FROM crr_subcategory));
    `);

    await queryInterface.bulkInsert('crr_gl_subhead', [
      { id: 1, subcategoryId: 1, name: 'ADVERTISING & PUBLICITY' },
      { id: 2, subcategoryId: 1, name: `AFREXIMBANK'S FORMUS` },
      { id: 3, subcategoryId: 1, name: 'Afrexim Publications & reports' },
      { id: 4, subcategoryId: 1, name: 'Annual General meeting' },
      { id: 5, subcategoryId: 1, name: 'BOARD OF DIRECTORS MEETINGS' },
      { id: 6, subcategoryId: 1, name: 'FACTORING GROUP' },
      { id: 7, subcategoryId: 1, name: 'IN-HOUSE MEETINGS' },
      { id: 8, subcategoryId: 1, name: 'LAUNCHING OF NEW BRANCHES' },
      { id: 9, subcategoryId: 1, name: 'SPONSORSHIP' },
      { id: 10, subcategoryId: 1, name: 'Staff Social Events' },
      { id: 11, subcategoryId: 1, name: 'TRADE FAIR-IATF' },
      { id: 12, subcategoryId: 2, name: 'AUDIT' },
      { id: 13, subcategoryId: 2, name: 'Consulting Fees-Client related' },
      { id: 14, subcategoryId: 2, name: 'Consulting Fees - NON Client' },
      { id: 15, subcategoryId: 2, name: 'EQUITY RAISE COSTS' },
      { id: 16, subcategoryId: 2, name: 'INITIATIVES' },
      { id: 17, subcategoryId: 2, name: 'Launching new programmes' },
      { id: 18, subcategoryId: 2, name: 'Legal Fees - Client related' },
      { id: 19, subcategoryId: 2, name: 'Legal fees -NON Client related' },
      { id: 20, subcategoryId: 2, name: 'SUBSCRIPTIONS TO ONLINE PUBLIC' },
      { id: 21, subcategoryId: 2, name: `SURVEYS' FEES` },
      { id: 22, subcategoryId: 2, name: 'TRANSLATION' },
      { id: 23, subcategoryId: 3, name: 'BANK CHARGES CIB CAIRO LE' },
      { id: 24, subcategoryId: 3, name: 'BANK CHARGES CIB CAIRO US$' },
      { id: 25, subcategoryId: 3, name: 'BANK CHARGES CITI NY US$' },
      { id: 26, subcategoryId: 3, name: 'BANK CHARGES COMMERCIAL BANK O' },
      { id: 27, subcategoryId: 3, name: 'BANK CHARGES COMMERZ BANK EURO' },
      { id: 28, subcategoryId: 3, name: 'BANK CHARGES COMMERZ BANK US$' },
      { id: 29, subcategoryId: 3, name: 'BANK CHARGES FIRST BANK NIGERI' },
      { id: 30, subcategoryId: 3, name: 'BANK CHARGES HSBANK CHARGES LO' },
      { id: 31, subcategoryId: 3, name: 'BANK CHARGES KBC EUR' },
      { id: 32, subcategoryId: 3, name: 'BANK CHARGES RESERVE BANK OF Z' },
      { id: 33, subcategoryId: 3, name: `BANK CHARGES SCB COTE D\'IVOIRE` },
      { id: 34, subcategoryId: 3, name: 'BANK CHARGES SCB EUR' },
      { id: 35, subcategoryId: 3, name: 'BANK CHARGES SCB NIGERIA NGN' },
      { id: 36, subcategoryId: 3, name: 'BANK CHARGES SCB NIGERIA US$' },
      { id: 37, subcategoryId: 3, name: 'BANK CHARGES SCB UGANDA' },
      { id: 38, subcategoryId: 3, name: 'BANK CHARGES SCBANK-HARARE-Z$' },
      { id: 39, subcategoryId: 3, name: 'BANK CHARGES SCBANK-LONDON-US$' },
      { id: 40, subcategoryId: 3, name: 'BANK CHARGES WLB DUSSELDORF EU' },
      { id: 41, subcategoryId: 3, name: 'CONTINGENCIES' },
      { id: 42, subcategoryId: 3, name: 'COURIER' },
      { id: 43, subcategoryId: 3, name: 'Donations' },
      { id: 44, subcategoryId: 3, name: 'Donations - AFUN Salaries' },
      { id: 45, subcategoryId: 3, name: 'FIDELITY INSURANCE' },
      { id: 46, subcategoryId: 3, name: 'FURNITURE & EQUIPMENT INSURANC' },
      { id: 47, subcategoryId: 3, name: 'GROUP ACCIDENT & TRAVEL INSUR' },
      { id: 48, subcategoryId: 3, name: 'HQ/Branches insurance' },
      { id: 49, subcategoryId: 3, name: 'INSURANCE PREMIUM   ADMIN' },
      { id: 50, subcategoryId: 3, name: 'MISCELLANEOUS' },
      { id: 51, subcategoryId: 3, name: 'MOTOR VEHICLES INSURANCE' },
      { id: 52, subcategoryId: 3, name: 'PUBLIC LIABILITY INSURANCE' },
      { id: 53, subcategoryId: 3, name: 'REPRESENTATION' },
      { id: 54, subcategoryId: 3, name: 'Telephones' },
      { id: 55, subcategoryId: 4, name: 'IT infrastructure &Maintenance' },
      { id: 56, subcategoryId: 4, name: 'IT support Fees' },
      { id: 57, subcategoryId: 4, name: 'Software Maintenance Fees' },
      { id: 58, subcategoryId: 4, name: 'Software Subscr & License fees' },
      { id: 59, subcategoryId: 4, name: 'Subscr to trading platforms' },
      { id: 60, subcategoryId: 4, name: 'SUBSCRIPTION TO SWIFT' },
      { id: 61, subcategoryId: 4, name: 'Telecommunications & Internet' },
      { id: 62, subcategoryId: 5, name: 'MEMBERSHIP OF ASSOCIATIONS' },
      { id: 63, subcategoryId: 5, name: 'SUBSCRIPTION TO RATING AGENCIE' },
      { id: 64, subcategoryId: 6, name: 'EQUIPMENT /SYSTEMS REPAIR AND' },
      { id: 65, subcategoryId: 6, name: 'MAINT. OF BUILDINGS' },
      { id: 66, subcategoryId: 6, name: 'OFFICE IMPROVEMENTS' },
      { id: 67, subcategoryId: 6, name: 'OFFICE RENT' },
      { id: 68, subcategoryId: 6, name: 'Security and Safety' },
      { id: 69, subcategoryId: 6, name: 'UTILITIES ( WATER & ELECTRICIT' },
      { id: 70, subcategoryId: 7, name: 'E-learning' },
      { id: 71, subcategoryId: 7, name: 'Group trainings & Programmes' },
      { id: 72, subcategoryId: 7, name: 'Individual trainings' },
      { id: 73, subcategoryId: 7, name: 'Junior Professional programme' },
      { id: 74, subcategoryId: 7, name: 'Research Sabbatical programme' },
      { id: 75, subcategoryId: 7, name: 'Secondment programme' },
      { id: 76, subcategoryId: 7, name: 'STAFF EXIT RELATED EXPENSES' },
      { id: 77, subcategoryId: 8, name: 'BOOKS & PUBLICATIONS' },
      { id: 78, subcategoryId: 8, name: 'OFFICE EQUIPMENT LESS THAN$10K' },
      { id: 79, subcategoryId: 8, name: 'OFFICE SUPPLIES & STATIONERY' },
      { id: 80, subcategoryId: 8, name: 'PRINTING & REPRODUCTION' },
      { id: 81, subcategoryId: 9, name: 'Branch Visits' },
      { id: 82, subcategoryId: 9, name: 'Business missions' },
      { id: 83, subcategoryId: 9, name: 'Business Roadshows' },
      { id: 84, subcategoryId: 9, name: 'CONFERENCES & SEMINARS' },
      { id: 85, subcategoryId: 9, name: 'Non-deal roadshows' },
      { id: 86, subcategoryId: 9, name: 'Other general travels' },
      { id: 87, subcategoryId: 9, name: 'RUNNING AND MAINTENANCE OF VEH' },
      { id: 88, subcategoryId: 9, name: 'TRANSPORTATION EXPNSS' },
    ]);

    await queryInterface.sequelize.query(`
      SELECT setval(pg_get_serial_sequence('crr_gl_subhead','id'), (SELECT COALESCE(MAX(id),0) FROM crr_gl_subhead));
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('crr_gl_subhead_version');
    await queryInterface.dropTable('crr_gl_subhead');
    await queryInterface.dropTable('crr_subcategory');
    await queryInterface.dropTable('crr_domain');
    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS enum_crr_gl_subhead_version_businessFunction;`);
  },
};
