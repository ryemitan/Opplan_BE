import {
  ISubsectionIncludedStyles,
  ISubsectionSubsectionChildrenStyles,
} from '@common/interfaces/operation-plan.interface';

export const createSubsectionRootStyles = () => ({
  direction: null,
  format: '',
  indent: 0,
  type: 'root',
  version: 1,
});

export const createSubsectionChildrenStyles =
  (): ISubsectionSubsectionChildrenStyles => ({
    children: [],
    direction: null,
    format: '',
    indent: 0,
    type: 'paragraph',
    version: 1,
    textFormat: 0,
    textStyle: '',
  });

export const createIncludedChildrenStyles = (): ISubsectionIncludedStyles => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  type: 'text',
  version: 1,
});

export const createSubsectionObject = (
  children?: ISubsectionIncludedStyles & { text: string },
) => ({
  root: {
    children: [
      {
        ...createSubsectionChildrenStyles(),
        direction: 'ltr',
        children: [
          {
            ...createSubsectionChildrenStyles(),
            direction: 'ltr',
            children: children ? [children] : [],
          },
        ],
      },
    ],
    ...createSubsectionRootStyles(),
    direction: 'ltr',
  },
});

export const createDescriptionObject = () => {
  return {
    root: {
      children: [
        {
          ...createSubsectionChildrenStyles(),
          children: [
            {
              ...createSubsectionChildrenStyles(),
            },
          ],
        },
      ],
      ...createSubsectionRootStyles(),
    },
  };
};
