import * as request from 'supertest';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';

/**
 * Shared e2e helpers for publishing an OP-plan template so that
 * `POST /v1/operation-plan` (template-driven creation, AOP-6612) can succeed.
 *
 * Templates publish only for years `>= max(currentYear, 2027)`; the OP creatable
 * window ends at `currentYear + 1`. `Math.max(currentYear, 2027)` is the single
 * year that satisfies both, so specs that create OPs use it as their OP year.
 */

/** A minimal valid budget tree (one field per category; depth ≤ 3). */
export const validBudgetCategories = () => [
  {
    uid: 'rev',
    kind: 'revenue',
    label: 'Revenue',
    order: 0,
    fields: [{ uid: 'rf', label: 'Interest', order: 0 }],
    groups: [],
  },
  {
    uid: 'exp',
    kind: 'expenditure',
    label: 'Operating Expenditure',
    order: 1,
    fields: [{ uid: 'ef', label: 'Salaries', order: 0 }],
    groups: [],
  },
  {
    uid: 'cap',
    kind: 'capital_expenditure',
    label: 'Capital Expenditure',
    order: 2,
    fields: [{ uid: 'cf', label: 'Vehicle', order: 0 }],
    groups: [],
  },
];

export const opPlanElementsItem = (order: number) => ({
  uid: 'ope',
  type: ETemplateItemType.OP_PLAN_ELEMENTS,
  order,
  required: true,
});
export const budgetItem = (order: number) => ({
  uid: 'bud',
  type: ETemplateItemType.BUDGET,
  order,
  required: true,
  categories: validBudgetCategories(),
});
export const keyProcessesItem = (order: number) => ({
  uid: 'kp',
  type: ETemplateItemType.KEY_PROCESSES,
  order,
  required: true,
  columns: [{ uid: 'kp-c1', label: 'Key Processes', mandatory: true }],
});
export const manpowerItem = (order: number) => ({
  uid: 'mp',
  type: ETemplateItemType.MANPOWER_TABLE,
  order,
  required: true,
  columns: [{ uid: 'mp-c1', label: 'Staff', mandatory: true }],
});
export const workProgrammesItem = (order: number) => ({
  uid: 'wp',
  type: ETemplateItemType.WORK_PROGRAMMES,
  order,
  required: true,
  // AOP-6181: publishing now requires the Work Programmes element to carry at
  // least one complete pillar (error 266/267). A minimal valid pillar keeps the
  // shared "publishable template" helper publishable.
  pillars: [
    {
      uid: 'wp-p1',
      order: 1,
      name: 'Pillar 1',
      assignedEntities: [],
      tables: [
        {
          uid: 'wp-t1',
          order: 1,
          required: false,
          label: [{ kind: 'text', value: 'Strategic Initiatives' }],
          columns: [{ uid: 'wp-c1', label: 'Initiative' }],
        },
      ],
    },
  ],
});

/** A single section holding all five mandatory elements + a valid budget. */
export const standardMandatorySection = () => ({
  uid: 'sec-a',
  titleFormat: [{ kind: 'text', value: 'Plan' }],
  order: 1,
  items: [
    opPlanElementsItem(1),
    budgetItem(2),
    keyProcessesItem(3),
    manpowerItem(4),
    workProgrammesItem(5),
  ],
});

/**
 * A second, narrative section (subsection + add-field). Carries no Budget /
 * Work-Programmes element — those are template-scoped singletons, so they must
 * not be duplicated across sections. Mirrors the proven `addFieldSections`
 * shape in `operation-plan-from-template.e2e-spec.ts`. Used to give an OP two
 * distinct sections (e.g. the AOP-3677 concurrent-edit tests need `k1`/`k2`).
 */
export const narrativeSection = (order: number) => ({
  uid: 'sec-b',
  titleFormat: [{ kind: 'text', value: 'Overview' }],
  order,
  items: [
    {
      uid: 'sec-b-sub',
      type: ETemplateItemType.SUBSECTION,
      order: 1,
      required: false,
      visibleForSubsidiary: false,
      predefinedText: [{ kind: 'text', value: 'Mission' }],
    },
    {
      uid: 'sec-b-af',
      type: ETemplateItemType.ADD_FIELD,
      order: 2,
      visibleForSubsidiary: false,
    },
  ],
});

let templateSeq = 0;

/**
 * Creates, configures and publishes a template with the given sections for
 * `year`; returns its id. Asserts each step so a setup failure surfaces clearly.
 */
export async function publishTemplate(
  httpServer: unknown,
  sections: unknown[],
  year: number,
): Promise<string> {
  templateSeq += 1;
  const name = `Tpl ${templateSeq}-${Date.now()}`;

  const created = await request(httpServer as never)
    .post('/v1/op-plan-templates')
    .send({ name });
  expect(created.status).toBe(201);
  const id = created.body.id as string;

  const put = await request(httpServer as never)
    .put(`/v1/op-plan-templates/${id}`)
    .send({
      name,
      opPlanTitleFormat: [{ kind: 'text', value: `OP Plan ${year}` }],
      sections,
    });
  expect(put.status).toBe(200);

  const published = await request(httpServer as never)
    .post(`/v1/op-plan-templates/${id}/publish`)
    .send({ year });
  expect(published.status).toBe(200);

  return id;
}

/** Publishes a standard single-section, all-mandatory template for `year`. */
export async function publishStandardTemplate(
  httpServer: unknown,
  year: number,
): Promise<string> {
  return publishTemplate(httpServer, [standardMandatorySection()], year);
}

/**
 * Publishes a two-section template (mandatory section + a narrative section)
 * for `year`, so a created OP has two distinct sections.
 */
export async function publishTwoSectionTemplate(
  httpServer: unknown,
  year: number,
): Promise<string> {
  return publishTemplate(
    httpServer,
    [standardMandatorySection(), narrativeSection(2)],
    year,
  );
}
