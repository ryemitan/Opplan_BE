import {
  ISubsectionIncludedStyles,
  ISubsectionSubsectionChildrenStyles,
} from '@common/interfaces/operation-plan.interface';

// @TODO: Remove if deprecated
export const createIncludedChildrenStyles = (): ISubsectionIncludedStyles => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  type: 'text',
  version: 1,
});

export const createSubsectionRootStyles = () => ({
  direction: null,
  format: '',
  indent: 0,
  type: 'root',
  version: 1,
});

export const createSubsectionChildrenStyles =
  (): ISubsectionSubsectionChildrenStyles => ({
    direction: null,
    format: '',
    indent: 0,
    type: 'paragraph',
    version: 1,
    textFormat: 0,
    textStyle: '',
  });

export const createSubsectionObject = (
  children?: ISubsectionSubsectionChildrenStyles & { text: string },
) => ({
  root: {
    children: [
      {
        children: children ? [children] : [],
        ...createSubsectionChildrenStyles(),
      },
    ],
    ...createSubsectionRootStyles(),
  },
});

export const createDescriptionObject = () => {
  return {
    root: {
      children: [
        {
          children: [
            {
              ...createSubsectionChildrenStyles(),
              text: '',
            },
          ],
          ...createSubsectionChildrenStyles(),
        },
      ],
      ...createSubsectionRootStyles(),
    },
  };
};
