// module.exports = {
//   async up(queryInterface, Sequelize) {
//     await queryInterface.createTable('operational_plan_recall', {
//       id: {
//         type: Sequelize.INTEGER,
//         allowNull: false,
//         primaryKey: true,
//         autoIncrement: true,
//         unique: true,
//       },

//       documentId: {
//         type: Sequelize.INTEGER,
//         allowNull: false,
//         references: {
//           model: 'target_type',
//           key: 'id',
//         },
//         onDelete: 'CASCADE',
//       },

//       version: {
//         type: Sequelize.STRING,
//         allowNull: false,
//       },

//       isRecalled: {
//         type: Sequelize.BOOLEAN,
//         allowNull: false,
//         defaultValue: false,
//       },

//       recallFromStage: {
//         type: Sequelize.STRING,
//         allowNull: false,
//       },

//       canBeRecalled: {
//         type: Sequelize.BOOLEAN,
//         allowNull: false,
//         defaultValue: false,
//       },

//       documentOwner: {
//         type: Sequelize.STRING,
//         allowNull: false,
//       },
//     });
//   },

//   async down(queryInterface) {
//     await queryInterface.dropTable('operational_plan_recall');
//   },
// };
