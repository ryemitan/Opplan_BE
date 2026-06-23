import { EActivityType } from '../../../common/enums/activity-type.enum';
import { IActivityEntity } from '../../../modules/operation-plan/interfaces/activity-entity.interface';
import { resolveStepActivityContext } from './progress-reporting-audit.helper';

describe('resolveStepActivityContext', () => {
  it('uses the step description as the summary and the owning activity name as the parent', () => {
    const entities: IActivityEntity[] = [
      {
        type: EActivityType.PROGRAMME,
        item: { id: 1, name: 'Customer Growth' },
        children: [
          {
            type: EActivityType.ACTIVITY,
            item: { id: 2, name: 'Improve onboarding' },
            children: [
              {
                type: 'STEP',
                item: { id: 99, name: undefined as unknown as string },
                description: 'Draft onboarding checklist',
                children: [],
              },
            ],
          },
        ],
      },
    ];

    const result = resolveStepActivityContext(
      { sections: { section4: { entities } } } as any,
      99,
    );

    expect(result.activityName).toBe('Draft onboarding checklist');
    expect(result.parentActivityName).toBe('Improve onboarding');
  });

  it('resolves the owning activity even when its type is the legacy numeric code', () => {
    const entities: IActivityEntity[] = [
      {
        type: 4 as unknown as EActivityType,
        item: { id: 2, name: 'Numeric Activity' },
        children: [
          {
            type: 'STEP',
            item: { id: 55 },
            description: 'Numeric step label',
            children: [],
          } as unknown as IActivityEntity,
        ],
      },
    ];

    const result = resolveStepActivityContext(
      { sections: { section4: { entities } } } as any,
      55,
    );

    expect(result.activityName).toBe('Numeric step label');
    expect(result.parentActivityName).toBe('Numeric Activity');
  });

  it('falls back to the step item name, then "Step {id}", when there is no description', () => {
    const withItemName: IActivityEntity[] = [
      {
        type: EActivityType.ACTIVITY,
        item: { id: 2, name: 'Owning Activity' },
        children: [
          {
            type: 'STEP',
            item: { id: 7, name: 'Step item name' },
            children: [],
          },
        ],
      },
    ];

    const itemNameResult = resolveStepActivityContext(
      { sections: { section4: { entities: withItemName } } } as any,
      7,
    );
    expect(itemNameResult.activityName).toBe('Step item name');
    expect(itemNameResult.parentActivityName).toBe('Owning Activity');

    const noLabel: IActivityEntity[] = [
      {
        type: EActivityType.ACTIVITY,
        item: { id: 2, name: 'Owning Activity' },
        children: [
          {
            type: 'STEP',
            item: { id: 8 },
            children: [],
          } as unknown as IActivityEntity,
        ],
      },
    ];
    const fallbackResult = resolveStepActivityContext(
      { sections: { section4: { entities: noLabel } } } as any,
      8,
    );
    expect(fallbackResult.activityName).toBe('Step 8');
    expect(fallbackResult.parentActivityName).toBe('Owning Activity');
  });

  it('resolves the entities section by presence, under any (non-section4) key', () => {
    const entities: IActivityEntity[] = [
      {
        type: EActivityType.ACTIVITY,
        item: { id: 2, name: 'Owning Activity' },
        children: [
          {
            type: 'STEP',
            item: { id: 42 },
            description: 'Dynamic-key step',
            children: [],
          } as unknown as IActivityEntity,
        ],
      },
    ];

    // A template-driven plan: entities live under an opaque key at an
    // arbitrary position, alongside an unrelated section.
    const sections = {
      intro: { title: 'Intro', content: [] },
      'a1b2c3-opaque': { title: 'OP Plan Elements', entities },
    };

    const result = resolveStepActivityContext({ sections } as any, 42);

    expect(result.activityName).toBe('Dynamic-key step');
    expect(result.parentActivityName).toBe('Owning Activity');
  });

  it('handles sections stored as a Map and returns a fallback for unknown steps', () => {
    const sections = new Map<string, { entities?: IActivityEntity[] }>();
    sections.set('section4', {
      entities: [
        {
          type: EActivityType.ACTIVITY,
          item: { id: 2, name: 'Owning Activity' },
          children: [
            {
              type: 'STEP',
              item: { id: 10 },
              description: 'Mapped step',
              children: [],
            } as unknown as IActivityEntity,
          ],
        },
      ],
    });

    expect(
      resolveStepActivityContext({ sections } as any, 10).activityName,
    ).toBe('Mapped step');
    expect(
      resolveStepActivityContext({ sections } as any, 999).activityName,
    ).toBe('Step 999');
  });
});
