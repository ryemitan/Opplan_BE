import { ETemplateTitleToken } from '../../op-plan-template/enums/template-title-token.enum';
import { TitleFormat } from '../../op-plan-template/types/title-format.type';
import {
  resolveTitleFormat,
  TitleResolutionContext,
} from './resolve-title-format.util';

const ctx: TitleResolutionContext = {
  year: 2027,
  fullName: 'Treasury and Markets',
  shortName: 'TRME',
  entityTypeLabel: 'Division',
};

describe('resolveTitleFormat', () => {
  it('resolves each token and joins text segments', () => {
    const format: TitleFormat = [
      { kind: 'token', token: ETemplateTitleToken.ORG_FULL_NAME },
      { kind: 'text', value: ' (' },
      { kind: 'token', token: ETemplateTitleToken.ORG_SHORT_NAME },
      { kind: 'text', value: ') ' },
      { kind: 'token', token: ETemplateTitleToken.ENTITY_TYPE },
      { kind: 'text', value: ' ' },
      { kind: 'token', token: ETemplateTitleToken.CURRENT_YEAR },
      { kind: 'text', value: '/' },
      { kind: 'token', token: ETemplateTitleToken.FUTURE_YEAR },
      { kind: 'text', value: ' Operational Plan' },
    ];

    expect(resolveTitleFormat(format, ctx)).toBe(
      'Treasury and Markets (TRME) Division 2027/2028 Operational Plan',
    );
  });

  it('resolves FUTURE_YEAR as the year after the selected year', () => {
    const format: TitleFormat = [
      { kind: 'token', token: ETemplateTitleToken.FUTURE_YEAR },
    ];

    expect(resolveTitleFormat(format, { ...ctx, year: 2030 })).toBe('2031');
  });

  it('returns an empty string for an empty or absent format', () => {
    expect(resolveTitleFormat([], ctx)).toBe('');
    expect(resolveTitleFormat(null, ctx)).toBe('');
    expect(resolveTitleFormat(undefined, ctx)).toBe('');
  });

  it('passes text-only segments through verbatim', () => {
    const format: TitleFormat = [{ kind: 'text', value: 'Required Manpower' }];

    expect(resolveTitleFormat(format, ctx)).toBe('Required Manpower');
  });

  it('renders ENTITY_TYPE from the caller-supplied label (e.g. "Unit" for a management unit)', () => {
    const format: TitleFormat = [
      { kind: 'token', token: ETemplateTitleToken.ENTITY_TYPE },
    ];

    expect(
      resolveTitleFormat(format, { ...ctx, entityTypeLabel: 'Unit' }),
    ).toBe('Unit');
  });

  it('resolves the assigned entity short names token', () => {
    const format: TitleFormat = [
      { kind: 'text', value: 'to be provided by ' },
      { kind: 'token', token: ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES },
    ];

    expect(
      resolveTitleFormat(format, {
        ...ctx,
        assignedEntityShortNames: 'CT4, CT3',
      }),
    ).toBe('to be provided by CT4, CT3');

    // Absent from context (any non-pillar-table format) → renders empty.
    expect(
      resolveTitleFormat(
        [
          {
            kind: 'token',
            token: ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES,
          },
        ],
        ctx,
      ),
    ).toBe('');
  });
});
