import { detectSectionConflicts } from './detect-section-conflicts.util';

/**
 * 3-way, section-keyed conflict detection (AOP-3677). `base` is the fork-time
 * snapshot, `theirs` the freshly published main, `mine` the user's copy. A
 * section conflicts only when it changed on BOTH sides relative to base and the
 * results differ. Sections use tiny `{ title }` shapes — the util is agnostic
 * to section internals (it delegates equality to `compareObjects`).
 */

// The util is purely structural; fixtures are intentionally minimal, so cast
// through the util's own parameter types rather than build full `Section`s.
type Args = Parameters<typeof detectSectionConflicts>;
const run = (base: unknown, theirs: unknown, mine: unknown) =>
  detectSectionConflicts(base as Args[0], theirs as Args[1], mine as Args[2]);

describe('detectSectionConflicts', () => {
  it('reports no conflict when users changed different sections', () => {
    const base = { s1: { title: 'A' }, s2: { title: 'B' } };
    const theirs = { s1: { title: 'A' }, s2: { title: 'B — published' } };
    const mine = { s1: { title: 'A — my edit' }, s2: { title: 'B' } };

    const { conflicts, merged } = run(base, theirs, mine);

    expect(conflicts).toEqual([]);
    // My section stays mine; the other user's section fast-forwards in.
    expect(merged.s1).toEqual({ title: 'A — my edit' });
    expect(merged.s2).toEqual({ title: 'B — published' });
  });

  it('reports a conflict when both changed the same section differently', () => {
    const base = { s1: { title: 'A' } };
    const theirs = { s1: { title: 'A — theirs' } };
    const mine = { s1: { title: 'A — mine' } };

    const { conflicts, merged } = run(base, theirs, mine);

    expect(conflicts).toEqual([
      {
        path: 'sections.s1.title',
        valueInMain: 'A — theirs',
        valueInCopy: 'A — mine',
      },
    ]);
    // Copy's value is kept until the user resolves.
    expect(merged.s1).toEqual({ title: 'A — mine' });
  });

  it('fast-forwards a section changed only in the published version', () => {
    const base = { s1: { title: 'A' } };
    const theirs = { s1: { title: 'A — published' } };
    const mine = { s1: { title: 'A' } };

    const { conflicts, merged } = run(base, theirs, mine);

    expect(conflicts).toEqual([]);
    expect(merged.s1).toEqual({ title: 'A — published' });
  });

  it('reports no conflict when both made the same edit', () => {
    const base = { s1: { title: 'A' } };
    const theirs = { s1: { title: 'A — same edit' } };
    const mine = { s1: { title: 'A — same edit' } };

    const { conflicts, merged } = run(base, theirs, mine);

    expect(conflicts).toEqual([]);
    expect(merged.s1).toEqual({ title: 'A — same edit' });
  });

  it('ignores volatile-key-only drift (uid/rowId) as unchanged', () => {
    // Same visible content, regenerated ids on each side → not a conflict.
    const base = { s1: { title: 'A', table: { data: [{ uid: 'u0', v: 1 }] } } };
    const theirs = {
      s1: { title: 'A', table: { data: [{ uid: 'u1', v: 1 }] } },
    };
    const mine = {
      s1: { title: 'A', table: { data: [{ rowId: 'r1', v: 1 }] } },
    };

    const { conflicts } = run(base, theirs, mine);

    expect(conflicts).toEqual([]);
  });
});
