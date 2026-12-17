import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

export const notFound = (req, res) => {
  res.status(404).json({ error: 'Not found' });
};

// Express recognises an error handler by its 4 arguments.
// Keep all four, even though `next` is unused.
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  // body-parser errors (bad JSON, body too big)
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large' });
  }

  // Unknown error: the stack goes to the server log only, so you can see
  // which file and line failed. The client still gets a generic message.
  logger.error(
    { err: err.message, code: err.code, stack: err.stack },
    'Unhandled error'
  );
  res.status(500).json({ error: 'Internal server error' });
};