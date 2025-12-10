import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';
import { Types } from 'mongoose';
import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { CreateObjectiveDto } from '@modules/objective/dto/create-objective.dto';
import { toBytes } from '@common/constanst/constants';

export function IsNextYear(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isNextYear',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          if (typeof value !== 'number') return false;
          const currentYear = new Date().getFullYear();
          return value === currentYear + 1;
        },
        defaultMessage(args: ValidationArguments) {
          const currentYear = new Date().getFullYear();
          return `Year must be the next year (${currentYear + 1}).`;
        },
      },
    });
  };
}

export function IsValidImageFormat(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isValidImageFormat',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const allowedFormats = [
            'image/png',
            'image/jpeg',
            'image/jpg',
            'image/svg+xml',
            'image/jfif',
          ];
          if (typeof value !== 'string') return false;
          const format = value.split(';')[0];
          return allowedFormats.includes(format);
        },
        defaultMessage(args: ValidationArguments) {
          return `Invalid image format. Allowed formats are: png, jpg, jpeg, svg, jfif.`;
        },
      },
    });
  };
}

export function IsValidImageSize(
  maxSizeMB: number,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isValidImageSize',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const maxSizeBytes = toBytes.mb(maxSizeMB);
          if (typeof value !== 'string') return false;
          const base64String = value.split(',')[1];
          if (!base64String) return false;
          const byteLength = Buffer.from(base64String, 'base64').length;
          return byteLength <= maxSizeBytes;
        },
        defaultMessage(args: ValidationArguments) {
          return `Image size should not exceed ${maxSizeMB} MB.`;
        },
      },
    });
  };
}

export function IsMongoId(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isMongoId',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          return Types.ObjectId.isValid(value);
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be a valid MongoDB ObjectId`;
        },
      },
    });
  };
}

export function IsUniqueArray(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isUniqueArray',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          if (!Array.isArray(value)) {
            return false;
          }
          const uniqueValues = new Set(value);
          return uniqueValues.size === value.length;
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} should not contain duplicate values`;
        },
      },
    });
  };
}

export function IsTier2Valid(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isTier2Valid',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(
          tierId: EAssessmentLevelIdObjective,
          args: ValidationArguments,
        ): boolean {
          const obj = args.object as CreateObjectiveDto;

          if (tierId === EAssessmentLevelIdObjective.TIER_2) {
            // For Tier 2, must have either divisionId OR departmentId, but not both
            const hasDivision = !!obj.divisionId;
            const hasDepartment = !!obj.departmentId;

            if (hasDivision && hasDepartment) {
              return false; // Both provided - invalid
            }

            if (!hasDivision && !hasDepartment) {
              return false; // Neither provided - invalid
            }

            return true; // Exactly one provided - valid
          }

          return true; // Not Tier 2, validation passes
        },
        defaultMessage(args: ValidationArguments): string {
          return 'For Tier 2 objectives, provide either divisionId OR departmentId, not both';
        },
      },
    });
  };
}
