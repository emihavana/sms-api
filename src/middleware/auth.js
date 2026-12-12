import { instanceRepository } from '../repositories/instance.repository.js';
import { hashApiKey } from '../utils/apiKey.js';
import { AppError } from '../utils/AppError.js';

// Expects:  Authorization: Bearer <api key>
// On success, attaches req.instance = { id, name, webhookUrl }.
// Express 5 forwards errors from async middleware automatically,
// so throwing here ends up in errorHandler.
export const auth = async (req, res, next) => {
  const [scheme, key] = (req.headers.authorization || '').split(' ');

  if (scheme?.toLowerCase() !== 'bearer' || !key) {
    throw new AppError('Invalid or missing API key', 401);
  }

  const instance = await instanceRepository.findByApiKeyHash(hashApiKey(key));

  // Same message for "no header" and "wrong key", so attackers learn nothing
  if (!instance) {
    throw new AppError('Invalid or missing API key', 401);
  }

  req.instance = instance;
  next();
};