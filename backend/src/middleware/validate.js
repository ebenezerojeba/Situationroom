import { badRequest } from '../utils/http.js';

/** Validates req[source] against a zod schema and replaces it with the parsed value. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(badRequest('Validation failed: ' + details.map((d) => `${d.field || 'body'} ${d.message}`).join('; '), details));
  }
  if (source === 'query') req.validQuery = result.data;
  else req[source] = result.data;
  next();
};
