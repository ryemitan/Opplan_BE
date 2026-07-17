import { BadRequestException, ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';

/**
 * Unit tests for the Key Processes Table template validation (AOP-6607).
 * `validateKeyProcessesElement` is the hard-invariant check run on save:
 * template-wide singleton + unique column uids. It operates on the stored
 * `sections` array, so we call it directly with a bare service (no repo/redis
 * needed). Structural shape (1..11 columns, non-empty labels, `required`
 * pinned true) is DTO-enforced and covered by the e2e suite.
 */
describe('OpPlanTemplateService — key processes element validation', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  // The four predefined columns (one non-mandatory: Outcomes). Typed loosely
  // so tests can mutate columns freely.
  const predefinedColumns = () => [
    { uid: 'kp-c1', label: 'Key Processes', mandatory: true },
    { uid: 'kp-c2', label: 'Outcomes', mandatory: false },
    { uid: 'kp-c3', label: 'Deliverables', mandatory: true },
    { uid: 'kp-c4', label: 'Primary Customers', mandatory: true },
  ];

  const validKeyProcesses = (overrides: Record<string, unknown> = {}): any => ({
    uid: 'kp1',
    type: ETemplateItemType.KEY_PROCESSES,
    order: 1,
    label: 'Key Processes',
    required: true,
    columns: predefinedColumns(),
    ...overrides,
  });

  const sectionsWith = (...items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // `validateKeyProcessesElement` is private; reach it via a cast.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateKeyProcessesElement: (s: unknown[]) => void;
      }
    ).validateKeyProcessesElement(sections);

  it('accepts a single well-formed key-processes element', () => {
    expect(() => validate(sectionsWith(validKeyProcesses()))).not.toThrow();
  });

  it('is a no-op when there is no key-processes element', () => {
    const subsection = {
      uid: 's-item',
      type: ETemplateItemType.SUBSECTION,
      order: 1,
      label: '',
      required: false,
      predefinedText: [],
    };
    expect(() => validate(sectionsWith(subsection))).not.toThrow();
  });

  it('rejects a second key-processes element even in another section', () => {
    const sections = [
      { uid: 's1', titleFormat: [], order: 1, items: [validKeyProcesses()] },
      {
        uid: 's2',
        titleFormat: [],
        order: 2,
        items: [validKeyProcesses({ uid: 'kp2' })],
      },
    ];
    expect(() => validate(sections)).toThrow(ConflictException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as ConflictException).getResponse()).toMatchObject({
        error_code: 229,
      });
    }
  });

  it('rejects duplicate column uids', () => {
    const sections = sectionsWith(
      validKeyProcesses({
        columns: [
          { uid: 'dup', label: 'Key Processes', mandatory: true },
          { uid: 'dup', label: 'Deliverables', mandatory: true },
        ],
      }),
    );
    expect(() => validate(sections)).toThrow(BadRequestException);
    try {
      validate(sections);
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject({
        error_code: 230,
      });
    }
  });
});
