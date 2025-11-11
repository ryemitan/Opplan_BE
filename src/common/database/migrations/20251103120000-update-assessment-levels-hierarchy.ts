import {
  EAssessmentLevelIdObjective,
  EAssessmentLevelOP,
  EAssessmentLevelType,
} from '@common/enums/assessment-level.enum';
import { QueryInterface } from 'sequelize';

module.exports = {
  async up(queryInterface: QueryInterface) {
    // Update existing assessment levels to reflect new hierarchy
    // Old: Tier 1 (Cluster), Tier 1.75 (Division), Tier 2 (Department)
    // New: Tier 1 (Cluster), Tier 2 (Division/Department direct to Cluster), Tier 2.5 (Department via Division)

    // Step 1: Update existing Tier 2 to Tier 2.5 for OP type (Department level via Division)
    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: EAssessmentLevelOP.TIER_2_5,
        updatedAt: new Date(),
      },
      {
        id: 3, // Old Tier 2 OP -> New Tier 2.5 OP
        type: EAssessmentLevelType.OP,
      },
    );

    // Step 2: Update existing Tier 2 to Tier 2.5 for objective type (Department level via Division)
    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: EAssessmentLevelOP.TIER_2_5,
        updatedAt: new Date(),
      },
      {
        id: EAssessmentLevelIdObjective.TIER_2_5, // Old Tier 2 objective (id=7) -> New Tier 2.5
        type: EAssessmentLevelType.OBJECTIVE,
      },
    );

    // Step 3: update Tier 1.75 to Tier 2 for OP type (Division level)
    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: EAssessmentLevelOP.TIER_2,
        updatedAt: new Date(),
      },
      {
        id: 2, // Old Tier 1.75 OP -> New Tier 2 OP
        type: EAssessmentLevelType.OP,
      },
    );

    // Step 4: Update Tier 1.75 to Tier 2 for objective type (Division level)
    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: EAssessmentLevelOP.TIER_2,
        updatedAt: new Date(),
      },
      {
        id: EAssessmentLevelIdObjective.TIER_2, // Old Tier 1.75 objective (id=6) -> New Tier 2
        type: EAssessmentLevelType.OBJECTIVE,
      },
    );
  },

  async down(queryInterface: QueryInterface) {
    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: 'Tier 1.75',
        updatedAt: new Date(),
      },
      {
        id: 2,
        type: EAssessmentLevelType.OP,
      },
    );

    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: 'Tier 1.75',
        updatedAt: new Date(),
      },
      {
        id: EAssessmentLevelIdObjective.TIER_2,
        type: EAssessmentLevelType.OBJECTIVE,
      },
    );

    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: EAssessmentLevelOP.TIER_2,
        updatedAt: new Date(),
      },
      {
        id: 3,
        type: EAssessmentLevelType.OP,
      },
    );

    await queryInterface.bulkUpdate(
      'assessment_level',
      {
        title: EAssessmentLevelOP.TIER_2,
        updatedAt: new Date(),
      },
      {
        id: EAssessmentLevelIdObjective.TIER_2_5,
        type: EAssessmentLevelType.OBJECTIVE,
      },
    );
  },
};
