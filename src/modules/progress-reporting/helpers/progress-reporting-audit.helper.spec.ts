import { EActivityType } from '@common/enums/activity-type.enum';
import { IActivityEntity } from '@modules/operation-plan/interfaces/activity-entity.interface';
import { resolveStepActivityContext } from './progress-reporting-audit.helper';

describe('resolveStepActivityContext', () => {
  it('returns parent ACTIVITY name and grandparent for a nested step', () => {
    const entities: IActivityEntity[] = [
      {
        type: EActivityType.ACTIVITY,
        item: { id: 1, name: 'Key Activity Parent' },
        children: [
          {
            type: EActivityType.ACTIVITY,
            item: { id: 2, name: 'My Activity' },
            children: [
              {
                type: 'STEP',
                item: { id: 99, name: 'Step 1' },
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

    expect(result.activityName).toBe('My Activity');
    expect(result.parentActivityName).toBe('Key Activity Parent');
    expect(result.stepName).toBe('Step 1');
  });
});
