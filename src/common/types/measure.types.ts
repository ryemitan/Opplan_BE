import { Measure } from '@common/database/models/measure.model';

export type TMeasureWithHasOPFlag = Partial<Measure> & {
  hasOpPlan: boolean;
};

export type TMeasureWithOPTitles = TMeasureWithHasOPFlag & {
  opTitles: string[];
};
