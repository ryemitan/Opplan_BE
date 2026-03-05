export enum EAssessmentLevelType {
  OP = 'op',
  OBJECTIVE = 'objective',
}

export enum EAssessmentLevelOP {
  TIER_1 = 'Tier 1',
  TIER_2 = 'Tier 2',
  TIER_2_5 = 'Tier 2.5',
  TIER_3 = 'Tier 3',
}

export enum EAssessmentLevelIdOP {
  TIER_1 = 1,
  TIER_2 = 2,
  TIER_2_5 = 3,
  TIER_3 = 4,
}

export enum EAssessmentLevelIdObjective {
  TIER_1 = 5, // Cluster level
  TIER_2 = 6, // Division tier (Division → Cluster) OR Department tier (Department → Cluster)
  TIER_2_5 = 7, // Department tier (Department → Division → Cluster)
}
