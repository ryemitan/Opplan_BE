module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`
      CREATE EXTENSION IF NOT EXISTS ltree
    `);

    await queryInterface.createTable('work_entity_type', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        unique: true,
      },
      name: {
        type: Sequelize.TEXT,
        allowNull: false,
        unique: true,
      },
    });

    await queryInterface.bulkInsert('work_entity_type', [
      { id: 1, name: 'INITIATIVE' },
      { id: 2, name: 'PROGRAMME' },
      { id: 3, name: 'PROJECT' },
      { id: 4, name: 'KEY-ACTIVITY' },
    ]);

    await queryInterface.createTable('work_entity', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        unique: true,
      },
      typeId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'work_entity_type',
          key: 'id',
        },
      },
      path: {
        type: 'ltree',
        allowNull: false,
      },
      name: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      responsibleDivisionId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'division',
          key: 'id',
        },
        allowNull: true,
      },
      responsibleDepartmentId: {
        type: Sequelize.INTEGER,
        references: {
          model: 'department',
          key: 'id',
        },
        allowNull: true,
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
      CREATE INDEX work_entity_path_idx ON work_entity USING GIST (path)
    `);
    await queryInterface.addIndex('work_entity', ['"typeId"']);
    await queryInterface.sequelize.query(`
      ALTER TABLE work_entity ADD CONSTRAINT work_entity_path_nonempty CHECK (nlevel(path) >= 1)
    `);
    // unique index for name when typeId is 1 or 2 (INITIATIVE, PROGRAMME)
    await queryInterface.sequelize.query(`
      CREATE UNIQUE INDEX work_entity_name_unique ON work_entity (lower(name)) WHERE "typeId" IN (1, 2)
    `);
    // check constraint for responsible columns
    await queryInterface.sequelize.query(`
      ALTER TABLE work_entity ADD CONSTRAINT work_entity_responsible_xor_chk
      CHECK (
        ("typeId" IN (3, 4) AND
        (
          ("responsibleDivisionId" IS NOT NULL AND "responsibleDepartmentId" IS NULL) OR
          ("responsibleDivisionId" IS NULL AND "responsibleDepartmentId" IS NOT NULL)
        ))
        OR
        ("typeId" NOT IN (3, 4) AND "responsibleDivisionId" IS NULL AND "responsibleDepartmentId" IS NULL) 
      );
    `);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('work_entity');
    await queryInterface.dropTable('work_entity_type');
  },
};
