import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

const DEFAULT_MAX_BYTES = 262_144;

/**
 * Ensures value is a plain object (not array/null) and JSON size is bounded.
 */
export function IsSerializedEditorState(
  maxBytes: number = DEFAULT_MAX_BYTES,
  validationOptions?: ValidationOptions,
) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isSerializedEditorState',
      target: object.constructor,
      propertyName,
      constraints: [maxBytes],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const limit = (args.constraints[0] as number) ?? DEFAULT_MAX_BYTES;
          if (
            value === null ||
            typeof value !== 'object' ||
            Array.isArray(value)
          ) {
            return false;
          }
          try {
            return Buffer.byteLength(JSON.stringify(value), 'utf8') <= limit;
          } catch {
            return false;
          }
        },
        defaultMessage(args: ValidationArguments) {
          const limit = (args.constraints[0] as number) ?? DEFAULT_MAX_BYTES;
          return `text must be a Lexical JSON object and not exceed ${limit} bytes when serialized`;
        },
      },
    });
  };
}
