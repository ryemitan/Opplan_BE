export interface Section4Entity {
  id: string;
  type: 'STEP';
  name: string;
  children?: Section4Entity[];
}

export interface OperationalPlanSection4 {
  entities: Section4Entity[];
}

export interface OperationalPlanOutput {
  id: string;
  sections: {
    section4: OperationalPlanSection4;
  };
  duplicatedActivitiesCount?: number;
  // other fields will remain as is
}
