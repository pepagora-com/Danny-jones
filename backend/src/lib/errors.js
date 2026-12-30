export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export const bad = (message, details) => new HttpError(400, message, details);
export const denied = (message = 'You do not have the right to do this.') => new HttpError(403, message);
export const missing = (what = 'This') => new HttpError(404, `${what} was not found.`);
export const conflict = (message) => new HttpError(409, message);

/** Parse with zod and turn problems into { field: message }. */
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const details = {};
  for (const issue of result.error.issues) details[issue.path.join('.') || 'form'] ??= issue.message;
  throw bad('Some fields need your attention.', details);
}
