import { buildTemplateAuditChanges } from './template-audit-diff.util';
import { ETemplateItemType } from '../enums/template-item-type.enum';
import { ETemplateTitleToken } from '../enums/template-title-token.enum';

/**
 * Unit tests for the "Template Updated" audit diff classifier (AOP-6692
 * Phase 2). Verifies the BA change table: Template Name / OP Plan Name Format /
 * Section {Add·Move·Rename·Delete·Subsidiary-Visibility} / Element
 * {Add·Move·Rename·Delete·Update·Subsidiary-Visibility·Mandatory}, all matched
 * by uid so a rename is not misread as delete+add.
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

  const fieldsOf = (changes: { field: string }[]) =>
    changes.map((c) => c.field);

  it('classifies a template name change', () => {
    const changes = buildTemplateAuditChanges(
      tpl({ name: 'Old' }),
      tpl({ name: 'New' }),
    );
    expect(changes).toEqual([
      { field: 'Template Name — Update', oldValue: 'Old', newValue: 'New' },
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
    const fmt = changes.find((c) => c.field === 'OP Plan Name Format — Update');
    expect(fmt).toBeDefined();
    expect(fmt?.oldValue).toBe('Overview {Organisation Short Name}');
    expect(fmt?.newValue).toBe('Plan for {Future Year}');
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
    const fields = fieldsOf(changes);
    expect(fields).toContain('Section: Del — Delete');
    expect(fields).toContain('Section: New — Add');
    expect(fields).toContain('Section: A2 — Move');
    expect(fields).toContain('Section: A2 — Rename');
    expect(fields).toContain('Section: A2 — Subsidiary Visibility Update');

    const move = changes.find((c) => c.field === 'Section: A2 — Move');
    expect(move).toMatchObject({
      oldValue: 'Position: 1',
      newValue: 'Position: 2',
    });
    const rename = changes.find((c) => c.field === 'Section: A2 — Rename');
    expect(rename).toMatchObject({ oldValue: 'A', newValue: 'A2' });
    const vis = changes.find(
      (c) => c.field === 'Section: A2 — Subsidiary Visibility Update',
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

    const fields = fieldsOf(buildTemplateAuditChanges(before, after));
    expect(fields).toContain('Element: Bar — Move');
    expect(fields).toContain('Element: Bar — Rename');
    expect(fields).toContain('Element: Bar — Subsidiary Visibility Update');
    expect(fields).toContain('Element: Bar — Mandatory/Optional Update');
    expect(fields).toContain('Element: Bar — Update');
    expect(fields).toContain('Element: Gone — Delete');
    expect(fields).toContain('Element: Budget — Add');

    const mandatory = buildTemplateAuditChanges(before, after).find(
      (c) => c.field === 'Element: Bar — Mandatory/Optional Update',
    );
    expect(mandatory).toMatchObject({
      oldValue: 'Optional',
      newValue: 'Mandatory',
    });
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

    const fields = fieldsOf(buildTemplateAuditChanges(before, after));
    expect(fields).toContain('Element: A — Delete');
    expect(fields.some((f) => f.includes('— Move'))).toBe(false);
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

    const fields = fieldsOf(buildTemplateAuditChanges(before, after));
    expect(fields).toContain('Element: New — Rename');
    expect(fields.some((f) => f.includes('Delete'))).toBe(false);
    expect(fields.some((f) => f.includes('Add'))).toBe(false);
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
