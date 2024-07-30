import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ async: false })
class DynamicObjectValidator implements ValidatorConstraintInterface {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  validate(value: any, args: ValidationArguments) {
    if (typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }

    for (const key in value) {
      if (!this.isSectionValid(value[key])) {
        return false;
      }
    }

    return true;
  }

  private isSectionValid(section: any) {
    if (typeof section !== 'object' || Array.isArray(section)) {
      return false;
    }

    if (typeof section.title !== 'string' || !section.title.trim()) {
      return false;
    }

    if (typeof section.content !== 'object' || Array.isArray(section.content)) {
      return false;
    }

    for (const subKey in section.content) {
      if (typeof section.content[subKey] !== 'string') {
        return false;
      }
    }

    return true;
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  defaultMessage(args: ValidationArguments) {
    return 'Each value in nested property sections must be a valid section object';
  }
}

export function IsDynamicObject(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: DynamicObjectValidator,
    });
  };
}
