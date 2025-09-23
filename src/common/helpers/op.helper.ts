import { ISubsectionIncludedStyles } from '@common/interfaces/operation-plan.interface';

export const createIncludedChildrenStyles = (): ISubsectionIncludedStyles => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  type: 'text',
  version: 1,
});

export const createSubsectionRootStyles = () => ({
  direction: 'ltr',
  format: '',
  indent: 0,
  type: 'root',
  version: 1,
});

export const createSubsectionChildrenStyles = () => ({
  direction: 'ltr',
  format: '',
  indent: 0,
  type: 'paragraph',
  version: 1,
  textStyle: '',
});

export const createSubsectionObject = (
  children?: ISubsectionIncludedStyles & { text: string },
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
              ...createIncludedChildrenStyles(),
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
