import { AppError } from '../utils/AppError.js';

// Usage in routes: validate(sendTextSchema)
// On success, req.body is replaced by the cleaned data (trimmed, typed).
export const validate = (schema) => (req, res, next) => {
  // Express 5: req.body is undefined when no body was sent
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.join('.');
    throw new AppError(field ? `${field}: ${issue.message}` : issue.message, 422);
  }
  req.body = result.data;
  next();
};