import { z } from 'zod';
import {
  type ItemSchema,
  type Mode,
  type SchemaField,
  type ValidationError,
  validateCreate,
  validateField,
  validateUpdate,
} from './engine';

type Params = Pick<ValidationError, 'code' | 'label' | 'details'>;

/** The server error code, label and details of an issue raised by this module. */
export const issueParams = (issue: z.core.$ZodIssue) => (issue as { params?: Params }).params;

/** Server error code, label and details ride in the zod issue's `params`. */
function report(ctx: z.RefinementCtx, errors: ValidationError[], prefix: string[] = []) {
  for (const { field, message, code, label, details } of errors) {
    ctx.addIssue({
      code: 'custom',
      message,
      path: field ? [...prefix, field] : prefix,
      params: { code, label, details },
    });
  }
}

/** Zod schema of the `fields` object of an item, built from a schema of `GET /schemas`. */
export function itemSchema(schema: ItemSchema, mode: Mode = 'create') {
  const validate = mode === 'create' ? validateCreate : validateUpdate;
  return z
    .record(z.string(), z.unknown())
    .superRefine((input, ctx) => report(ctx, validate(schema.name, schema, input)));
}

/** Zod schema of one field's value, for per-field form validation. */
export function fieldSchema(field: SchemaField, mode: Mode = 'create') {
  return z.unknown().superRefine((value, ctx) => report(ctx, validateField(field, value, mode)));
}
