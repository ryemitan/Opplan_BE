import { templatePreviewYear } from './template-preview-year.util';

describe('templatePreviewYear', () => {
  const someDayIn = (year: number) => new Date(year, 7, 21);

  it('keeps the published year of a published template', () => {
    expect(templatePreviewYear(2031, someDayIn(2026))).toBe(2031);
    expect(templatePreviewYear(2024, someDayIn(2026))).toBe(2024);
  });

  it('samples next year for a template with no published year', () => {
    // AOP-6995: it used to sample the current year.
    expect(templatePreviewYear(null, someDayIn(2026))).toBe(2027);
    expect(templatePreviewYear(undefined, someDayIn(2026))).toBe(2027);
  });

  it('rolls over with the calendar rather than pinning a year', () => {
    expect(templatePreviewYear(null, someDayIn(2029))).toBe(2030);
    expect(templatePreviewYear(null, new Date(2026, 11, 31, 23))).toBe(2027);
  });
});
