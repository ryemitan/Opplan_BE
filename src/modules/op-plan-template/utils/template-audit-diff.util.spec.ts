import { buildTemplateAuditChanges } from './template-audit-diff.util';
import { ETemplateItemType } from '../enums/template-item-type.enum';
import { ETemplateTitleToken } from '../enums/template-title-token.enum';

/**
 * Unit tests for the "Template Updated" audit diff classifier (AOP-6692
 * Phase 2). Verifies the BA change table: Template Name / OP Plan Name Format /
 * Section {Add·Move·Rename·Delete·Subsidiary-Visibility} / Element
 * {Add·Move·Rename·Delete·Update·Subsidiary-Visibility·Mandatory}, all matched
 * by uid so a rename is not misread as delete+add. Each change is split into a
 * "Change Area" (`field`) and a "Change Type" (`changeType`), matching the BA's
 * 4-column table — so the assertions below check both.
 */
describe('buildTemplateAuditChanges', () => {
  const text = (value: string) => ({ kind: 'text', value });
  const token = (t: ETemplateTitleToken) => ({ kind: 'token', token: t });

  const tpl = (over: Record<string, unknown> = {}) => ({
    name: 'T',
    opPlanTitleFormat: [text('OP Plan')],
    sections: [],
    ...over,
  });
  const section = (uid: string, over: Record<string, unknown> = {}) => ({
    uid,
    titleFormat: [text('Sec1')],
    order: 1,
    visibleForSubsidiary: false,
    items: [],
    ...over,
  });
  const item = (
    uid: string,
    type: ETemplateItemType,
    over: Record<string, unknown> = {},
  ) => ({
    uid,
    type,
    order: 1,
    required: false,
    visibleForSubsidiary: false,
    ...over,
  });

  /** Composite `Area — Type` key, for concise membership assertions. */
  const keysOf = (changes: { field: string; changeType?: string }[]) =>
    changes.map((c) => `${c.field} — ${c.changeType}`);

  it('classifies a template name change with a separate change area and type', () => {
    const changes = buildTemplateAuditChanges(
      tpl({ name: 'Old' }),
      tpl({ name: 'New' }),
    );
    expect(changes).toEqual([
      {
        field: 'Template Name',
        changeType: 'Update',
        oldValue: 'Old',
        newValue: 'New',
      },
    ]);
  });

  it('renders OP Plan Name Format old/new as text', () => {
    const changes = buildTemplateAuditChanges(
      tpl({
        opPlanTitleFormat: [
          text('Overview '),
          token(ETemplateTitleToken.ORG_SHORT_NAME),
        ],
      }),
      tpl({
        opPlanTitleFormat: [
          text('Plan for '),
          token(ETemplateTitleToken.FUTURE_YEAR),
        ],
      }),
    );
    const fmt = changes.find((c) => c.field === 'OP Plan Name Format');
    expect(fmt).toMatchObject({
      changeType: 'Update',
      oldValue: 'Overview {Organisation Short Name}',
      newValue: 'Plan for {Future Year}',
    });
  });

  it('classifies section add, move, rename, delete and visibility', () => {
    const before = tpl({
      sections: [
        section('s-keep', {
          titleFormat: [text('A')],
          order: 1,
          visibleForSubsidiary: false,
        }),
        section('s-del', { titleFormat: [text('Del')], order: 2 }),
      ],
    });
    const after = tpl({
      sections: [
        section('s-keep', {
          titleFormat: [text('A2')],
          order: 2,
          visibleForSubsidiary: true,
        }),
        section('s-add', { titleFormat: [text('New')], order: 1 }),
      ],
    });

    const changes = buildTemplateAuditChanges(before, after);
    const keys = keysOf(changes);
    expect(keys).toContain('Section: Del — Delete');
    expect(keys).toContain('Section: New — Add');
    expect(keys).toContain('Section: A2 — Move');
    expect(keys).toContain('Section: A2 — Rename');
    expect(keys).toContain('Section: A2 — Subsidiary Visibility Update');

    const move = changes.find(
      (c) => c.field === 'Section: A2' && c.changeType === 'Move',
    );
    expect(move).toMatchObject({
      oldValue: 'Position: 1',
      newValue: 'Position: 2',
    });
    const rename = changes.find(
      (c) => c.field === 'Section: A2' && c.changeType === 'Rename',
    );
    expect(rename).toMatchObject({ oldValue: 'A', newValue: 'A2' });
    const vis = changes.find(
      (c) =>
        c.field === 'Section: A2' &&
        c.changeType === 'Subsidiary Visibility Update',
    );
    expect(vis).toMatchObject({ oldValue: false, newValue: true });
  });

  it('classifies element add, move, rename, delete, internal-update, visibility and mandatory toggles', () => {
    const before = tpl({
      sections: [
        section('s1', {
          titleFormat: [text('S1')],
          items: [
            item('e-keep', ETemplateItemType.TABLE, {
              order: 1,
              label: 'Foo',
              required: false,
              visibleForSubsidiary: false,
              columns: [{ uid: 'c1', label: 'X' }],
            }),
            item('e-anchor', ETemplateItemType.TEXT_AREA, {
              order: 2,
              label: 'Anc',
            }),
            item('e-del', ETemplateItemType.TABLE, {
              order: 3,
              label: 'Gone',
            }),
          ],
        }),
      ],
    });
    const after = tpl({
      sections: [
        section('s1', {
          titleFormat: [text('S1')],
          items: [
            item('e-anchor', ETemplateItemType.TEXT_AREA, {
              order: 1,
              label: 'Anc',
            }),
            item('e-keep', ETemplateItemType.TABLE, {
              order: 2,
              label: 'Bar',
              required: true,
              visibleForSubsidiary: true,
              columns: [{ uid: 'c1', label: 'Y' }],
            }),
            item('e-add', ETemplateItemType.BUDGET, { order: 3 }),
          ],
        }),
      ],
    });

    const changes = buildTemplateAuditChanges(before, after);
    const keys = keysOf(changes);
    expect(keys).toContain('Element: Bar — Move');
    expect(keys).toContain('Element: Bar — Rename');
    expect(keys).toContain('Element: Bar — Subsidiary Visibility Update');
    expect(keys).toContain('Element: Bar — Mandatory/Optional Update');
    expect(keys).toContain('Element: Bar — Update');
    expect(keys).toContain('Element: Gone — Delete');
    expect(keys).toContain('Element: Budget — Add');

    const mandatory = changes.find(
      (c) =>
        c.field === 'Element: Bar' &&
        c.changeType === 'Mandatory/Optional Update',
    );
    expect(mandatory).toMatchObject({
      oldValue: 'Optional',
      newValue: 'Mandatory',
    });
  });

  it('names a label-less Add Field element by its display name, not the slug', () => {
    // The Add Field element (AOP-6768) carries no `label`, so the audit name
    // falls back to TEMPLATE_ELEMENT_LABELS — it must read '+ Add Field', never
    // the raw 'addField' slug (logs are read by bank staff).
    const before = tpl({ sections: [section('s1', { items: [] })] });
    const after = tpl({
      sections: [
        section('s1', {
          items: [item('af1', ETemplateItemType.ADD_FIELD, { order: 1 })],
        }),
      ],
    });

    const keys = keysOf(buildTemplateAuditChanges(before, after));
    expect(keys).toContain('Element: + Add Field — Add');
    expect(keys).not.toContain('Element: addField — Add');
  });

  it('does not report a Move for siblings shifted by a delete (index-based order re-compaction)', () => {
    const before = tpl({
      sections: [
        section('s1', {
          items: [
            item('a', ETemplateItemType.TABLE, { order: 1, label: 'A' }),
            item('b', ETemplateItemType.TABLE, { order: 2, label: 'B' }),
            item('c', ETemplateItemType.TABLE, { order: 3, label: 'C' }),
          ],
        }),
      ],
    });
    // Delete A; the FE re-compacts the survivors' order (B→1, C→2).
    const after = tpl({
      sections: [
        section('s1', {
          items: [
            item('b', ETemplateItemType.TABLE, { order: 1, label: 'B' }),
            item('c', ETemplateItemType.TABLE, { order: 2, label: 'C' }),
          ],
        }),
      ],
    });

    const changes = buildTemplateAuditChanges(before, after);
    expect(keysOf(changes)).toContain('Element: A — Delete');
    expect(changes.some((c) => c.changeType === 'Move')).toBe(false);
  });

  it('treats a same-uid label change as Rename, not delete+add', () => {
    const before = tpl({
      sections: [
        section('s1', {
          items: [item('e1', ETemplateItemType.TABLE, { label: 'Old' })],
        }),
      ],
    });
    const after = tpl({
      sections: [
        section('s1', {
          items: [item('e1', ETemplateItemType.TABLE, { label: 'New' })],
        }),
      ],
    });

    const changes = buildTemplateAuditChanges(before, after);
    expect(keysOf(changes)).toContain('Element: New — Rename');
    expect(changes.some((c) => c.changeType === 'Delete')).toBe(false);
    expect(changes.some((c) => c.changeType === 'Add')).toBe(false);
  });

  it('renders a first-time OP Plan Name Format set with a dash old value, not a blank cell', () => {
    // Regression (AOP-6692): the format was never set before, so the old side
    // is empty — it must render as "-", consistent with the Add/Delete rows.
    const changes = buildTemplateAuditChanges(
      tpl({ opPlanTitleFormat: [] }),
      tpl({
        opPlanTitleFormat: [
          text('OP plan test log format '),
          token(ETemplateTitleToken.CURRENT_YEAR),
        ],
      }),
    );
    const fmt = changes.find((c) => c.field === 'OP Plan Name Format');
    expect(fmt).toMatchObject({
      changeType: 'Update',
      oldValue: '-',
      newValue: 'OP plan test log format {Current Year}',
    });
  });

  it('reports a section Add with dash old and new values (name lives in the change area; no position per BA spec)', () => {
    const changes = buildTemplateAuditChanges(
      tpl({ sections: [] }),
      tpl({
        sections: [
          section('s-new', { titleFormat: [text('New Section')], order: 1 }),
        ],
      }),
    );
    const add = changes.find((c) => c.field === 'Section: New Section');
    expect(add).toMatchObject({
      changeType: 'Add',
      oldValue: '-',
      newValue: '-',
    });
  });

  it('reports a section Delete with dash old and new values (no position per BA spec)', () => {
    const changes = buildTemplateAuditChanges(
      tpl({
        sections: [
          section('s-gone', { titleFormat: [text('Gone')], order: 2 }),
        ],
      }),
      tpl({ sections: [] }),
    );
    const del = changes.find((c) => c.field === 'Section: Gone');
    expect(del).toMatchObject({
      changeType: 'Delete',
      oldValue: '-',
      newValue: '-',
    });
  });

  it('reports an element Add with its parent section and position as the new value (name stays in the change area)', () => {
    // The element's own name lives in the change area ("Element: text area 1");
    // the new value is its LOCATION, not its name.
    const changes = buildTemplateAuditChanges(
      tpl({
        sections: [section('s2', { titleFormat: [text('section 2')] })],
      }),
      tpl({
        sections: [
          section('s2', {
            titleFormat: [text('section 2')],
            items: [
              item('e1', ETemplateItemType.TEXT_AREA, {
                order: 1,
                label: 'text area 1',
              }),
            ],
          }),
        ],
      }),
    );
    const add = changes.find((c) => c.field === 'Element: text area 1');
    expect(add).toMatchObject({
      changeType: 'Add',
      oldValue: '-',
      newValue: 'Section: section 2, Position: 1',
    });
  });

  it('classifies the full "rename + set format + add sections + add elements" edit like the live log', () => {
    // Mirrors the reported scenario: rename the template, set the OP Plan Name
    // Format for the first time, add two sections, add two text areas into one.
    const before = tpl({
      name: 'Copy of test log 2',
      opPlanTitleFormat: [],
      sections: [],
    });
    const after = tpl({
      name: 'Test log 2.0',
      opPlanTitleFormat: [
        text('OP plan test log format '),
        token(ETemplateTitleToken.CURRENT_YEAR),
      ],
      sections: [
        section('s-bla', {
          titleFormat: [
            text('bla bla section '),
            token(ETemplateTitleToken.CURRENT_YEAR),
          ],
          order: 1,
        }),
        section('s-2', {
          titleFormat: [
            text('section 2 '),
            token(ETemplateTitleToken.ENTITY_TYPE),
          ],
          order: 2,
          items: [
            item('ta-1', ETemplateItemType.TEXT_AREA, {
              order: 1,
              label: 'text area 1',
            }),
            item('ta-2', ETemplateItemType.TEXT_AREA, {
              order: 2,
              label: 'text area 2',
            }),
          ],
        }),
      ],
    });

    const changes = buildTemplateAuditChanges(before, after);
    expect(changes).toEqual([
      {
        field: 'Template Name',
        changeType: 'Update',
        oldValue: 'Copy of test log 2',
        newValue: 'Test log 2.0',
      },
      {
        field: 'OP Plan Name Format',
        changeType: 'Update',
        oldValue: '-',
        newValue: 'OP plan test log format {Current Year}',
      },
      {
        field: 'Section: bla bla section {Current Year}',
        changeType: 'Add',
        oldValue: '-',
        newValue: '-',
      },
      {
        field: 'Section: section 2 {Entity Type}',
        changeType: 'Add',
        oldValue: '-',
        newValue: '-',
      },
      {
        field: 'Element: text area 1',
        changeType: 'Add',
        oldValue: '-',
        newValue: 'Section: section 2 {Entity Type}, Position: 1',
      },
      {
        field: 'Element: text area 2',
        changeType: 'Add',
        oldValue: '-',
        newValue: 'Section: section 2 {Entity Type}, Position: 2',
      },
    ]);
  });

  it('returns [] when nothing changed', () => {
    const before = tpl({
      sections: [
        section('s1', {
          items: [item('e1', ETemplateItemType.TABLE, { label: 'X' })],
        }),
      ],
    });
    const after = JSON.parse(JSON.stringify(before));
    expect(buildTemplateAuditChanges(before, after)).toEqual([]);
  });
});
