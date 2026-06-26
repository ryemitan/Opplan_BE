import { assignSectionIdentity } from './section-uids.util';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('assignSectionIdentity', () => {
  it('fills a missing uid (UUID v4) and order for each section', () => {
    const sections: Record<
      string,
      { title: string; uid?: unknown; order?: unknown }
    > = {
      section1: { title: 'Overview' },
      section4: { title: 'Operational Plan' },
    };

    const result = assignSectionIdentity(sections);

    expect(result.changed).toBe(true);
    expect(result.fieldsUpdated).toBe(4); // 2 uids + 2 orders
    expect(sections.section1.uid).toMatch(UUID_V4);
    expect(sections.section4.uid).toMatch(UUID_V4);
  });

  it('derives order from the legacy numeric key suffix', () => {
    const sections: Record<string, { title: string; order?: unknown }> = {
      section1: { title: 'a' },
      section3: { title: 'b' },
      section7: { title: 'c' },
    };

    assignSectionIdentity(sections);

    expect(sections.section1.order).toBe(1);
    expect(sections.section3.order).toBe(3);
    expect(sections.section7.order).toBe(7);
  });

  it('falls back to position for non-numeric (dynamic) keys', () => {
    const sections: Record<string, { title: string; order?: unknown }> = {
      abc123def: { title: 'a' }, // no trailing number
      another: { title: 'b' },
    };

    assignSectionIdentity(sections);

    expect(sections.abc123def.order).toBe(1);
    expect(sections.another.order).toBe(2);
  });

  it('NEVER regenerates an existing uid (cross-section refs depend on stability)', () => {
    const sections = {
      section1: { title: 'a', uid: 'keep-me-stable', order: 1 },
    };

    const result = assignSectionIdentity(sections);

    expect(sections.section1.uid).toBe('keep-me-stable');
    expect(result.changed).toBe(false);
    expect(result.fieldsUpdated).toBe(0);
  });

  it('preserves an existing order, including order === 0', () => {
    const sections = {
      section1: { title: 'a', uid: 'u1', order: 0 },
      section2: { title: 'b', uid: 'u2', order: 5 },
    };

    assignSectionIdentity(sections);

    expect(sections.section1.order).toBe(0);
    expect(sections.section2.order).toBe(5);
  });

  it('is idempotent — a second pass changes nothing', () => {
    const sections: Record<
      string,
      { title: string; uid?: unknown; order?: unknown }
    > = {
      section1: { title: 'a' },
      section6: { title: 'b' },
    };

    assignSectionIdentity(sections);
    const firstUid = sections.section1.uid;

    const second = assignSectionIdentity(sections);

    expect(second.changed).toBe(false);
    expect(second.fieldsUpdated).toBe(0);
    expect(sections.section1.uid).toBe(firstUid);
  });

  it('no-ops on non-object input and skips non-object section values', () => {
    expect(assignSectionIdentity(null)).toEqual({
      changed: false,
      fieldsUpdated: 0,
    });

    const sections = { section1: 'not-an-object' } as unknown;
    expect(assignSectionIdentity(sections)).toEqual({
      changed: false,
      fieldsUpdated: 0,
    });
  });
});
