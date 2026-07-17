import { Table } from '@common/database/schemas/table.schema';
import { createEmptyRichText } from '@common/helpers/op.helper';

/** The PG work-programme rows this builder needs (structural subset). */
export interface WorkProgrammeInput {
  id: number;
  name: string;
}

/** A single materialized work-programme row on the OP document. */
export interface WorkProgrammeRow {
  id: number;
  name: string;
  strategicTableTitle: string;
  strategicTable: Table;
  newProductsTable: Table;
  fundingStrategiesTable?: Table;
}

const STRATEGIC_TABLE_TITLE_MAIN = 'Strategic Initiatives and Activities';
const STRATEGIC_TABLE_TITLE_PILLAR_4 =
  'Strategic Initiatives, Activities, Funding strategies, Equity mobilisation plan';

// The 4th work programme (index 3) is Pillar 4 — it uses the extended strategic
// title and additionally carries a funding-strategies table.
const PILLAR_4_INDEX = 3;
const WORK_PROGRAMME_COUNT = 12;

/**
 * Builds the 12 work-programme rows for an OP document from the PG work
 * programmes. Extracted verbatim from the legacy prefill
 * (`OperationPlanService.getOpPlanPreFilledFields`) so both the legacy create
 * path and template materialization share one source — notably the Pillar 4
 * (index 3) funding-strategies-table quirk. The three empty tables are shared
 * across rows exactly as the original literal did (identity preserved before
 * the section-uid pass stamps them).
 *
 * Callers guarantee at least 12 valid programmes (validated upstream); only the
 * first 12 are used.
 */
export const buildWorkProgrammesSection = (
  workProgrammes: WorkProgrammeInput[],
): WorkProgrammeRow[] => {
  const strategicTable: Table = {
    columns: [],
    data: [
      {
        activityToBeImplemented: createEmptyRichText(),
        detailedDescription: createEmptyRichText(),
        specificActivitiesInvolved: createEmptyRichText(),
        measurableTargets: createEmptyRichText(),
        timeline: createEmptyRichText(),
      },
    ],
  };
  const fundingStrategiesTable: Table = {
    columns: [],
    data: [
      {
        fundingStrategies: createEmptyRichText(),
        detailedDescription: createEmptyRichText(),
        specificActivitiesInvolved: createEmptyRichText(),
        measurableTargets: createEmptyRichText(),
        timeline: createEmptyRichText(),
      },
    ],
  };
  const newProductsTable: Table = {
    columns: [],
    data: [
      {
        proposedProduct: createEmptyRichText(),
        briefDescription: createEmptyRichText(),
        implementationTimeline: createEmptyRichText(),
      },
    ],
  };

  return workProgrammes
    .slice(0, WORK_PROGRAMME_COUNT)
    .map((workProgram, index) => {
      const isPillar4 = index === PILLAR_4_INDEX;
      const row: WorkProgrammeRow = {
        id: workProgram.id,
        name: workProgram.name,
        strategicTableTitle: isPillar4
          ? STRATEGIC_TABLE_TITLE_PILLAR_4
          : STRATEGIC_TABLE_TITLE_MAIN,
        strategicTable,
        newProductsTable,
      };
      if (isPillar4) {
        row.fundingStrategiesTable = fundingStrategiesTable;
      }
      return row;
    });
};
