import { IActivityErrorVocabulary } from '@common/interfaces/error.interface';
import { EActivityType } from '@common/enums/activity-type.enum';

export const ACTIVITY_ERROR_VOCABULARY: Readonly<IActivityErrorVocabulary> = {
  PARENT_ACTIVITY_NOT_FOUND: {
    error_code: 22,
    message: 'Parent activity is not found',
  },
  NOT_UNIQUE_NAME: {
    error_code: 23,
    message: 'Activity with the same name already exists',
  },
  WRONG_PARENT_ACTIVITY_TYPE: {
    error_code: 24,
    message: 'Wrong parent activity type',
  },
  INITIATIVE_ACTIVITY_SHOULD_NOT_HAVE_PARENTS: {
    error_code: 25,
    message: `Activity with type ${EActivityType.INITIATIVE} should not have parents`,
  },
  ACTIVITY_NOT_FOUND: {
    error_code: 26,
    message: 'Activity not found',
  },
};
