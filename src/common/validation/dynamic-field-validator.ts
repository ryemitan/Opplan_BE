import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ async: false })
class DynamicObjectValidator implements ValidatorConstraintInterface {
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

    if ('content' in section && section.content !== undefined) {
      if (
        typeof section.content !== 'object' ||
        Array.isArray(section.content)
      ) {
        return false;
      }

      for (const subKey in section.content) {
        const contentValue = section.content[subKey];

        if (typeof contentValue === 'string') {
          continue;
        }

        if (typeof contentValue === 'object' && !Array.isArray(contentValue)) {
          if (!this.isTableValid(contentValue)) {
            return false;
          }
        } else {
          return false;
        }
      }
    }

    if ('withEntities' in section) {
      if (typeof section.withEntities !== 'boolean') {
        return false;
      }

      if (section.withEntities) {
        if (!Array.isArray(section.entities) || section.entities.length === 0) {
          return false;
        }

        for (const entity of section.entities) {
          if (!this.isEntityValid(entity)) {
            return false;
          }
        }
      } else if (section.entities !== undefined) {
        return false;
      }
    }

    return true;
  }

  private isEntityValid(entity: any) {
    if (typeof entity !== 'object' || Array.isArray(entity)) {
      return false;
    }

    if (typeof entity.type !== 'string' || !entity.type.trim()) {
      return false;
    }

    return true;
  }

  private isTableValid(table: any) {
    if (typeof table !== 'object' || Array.isArray(table)) {
      return false;
    }

    if (!Array.isArray(table.columns) || !Array.isArray(table.data)) {
      return false;
    }

    for (const column of table.columns) {
      if (typeof column.header !== 'string' || !column.header.trim()) {
        return false;
      }

      if (
        typeof column.accessorKey !== 'string' ||
        !column.accessorKey.trim()
      ) {
        return false;
      }

      if (column.size && typeof column.size !== 'number') {
        return false;
      }
    }

    for (const row of table.data) {
      if (typeof row !== 'object' || Array.isArray(row)) {
        return false;
      }

      for (const key in row) {
        if (typeof row[key] !== 'string') {
          return false;
        }
      }
    }

    return true;
  }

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
