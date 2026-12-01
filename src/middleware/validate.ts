import type { RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { ValidationError, type ErrorDetail } from '../errors/AppError';

export interface RequestSchemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

function toDetails(error: z.ZodError): ErrorDetail[] {
  return error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({ field: [...issue.path, key].join('.'), message: 'unknown field' }))
      : [{ field: issue.path.join('.'), message: issue.message }],
  );
}

/** Parses the request parts and stores the results for `valid(res)`. */
export const validate =
  (schemas: RequestSchemas): RequestHandler =>
  (req, res, next) => {
    const parsed: Record<string, unknown> = {};
    const details: ErrorDetail[] = [];
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) parsed[part] = result.data;
      else details.push(...toDetails(result.error));
    }
    if (details.length > 0) throw new ValidationError(undefined, details);
    res.locals.valid = parsed;
    next();
  };

/** The request parts validated by `validate(schemas)`, typed from the same schemas. */
export const valid = <S extends RequestSchemas>(
  res: Response,
): { [K in keyof S]: S[K] extends z.ZodType ? z.output<S[K]> : never } => res.locals.valid;
