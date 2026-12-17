import { instanceRepository } from '../repositories/instance.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { hashApiKey } from '../utils/apiKey.js';
import { getSessionToken, hashSessionToken } from '../utils/session.js';
import { AppError } from '../utils/AppError.js';

// Accepts a Bearer API key or a signed-in account session.
// On success, attaches req.instance = { id, name, webhookUrl }.
// Express 5 forwards errors from async middleware automatically,
// so throwing here ends up in errorHandler.
export const auth = async (req, res, next) => {
  const authorization = req.headers.authorization;
  if (authorization) {
    const [scheme, key] = authorization.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !key) {
      throw new AppError('Invalid or missing API key', 401);
    }

    const instance = await instanceRepository.findByApiKeyHash(hashApiKey(key));
    if (!instance) throw new AppError('Invalid or missing API key', 401);
    req.instance = instance;
    next();
    return;
  }

  const token = getSessionToken(req);
  if (!token) throw new AppError('Invalid or missing API key or session', 401);

  const user = await userRepository.findBySessionTokenHash(hashSessionToken(token));
  if (!user) throw new AppError('Invalid or missing API key or session', 401);

  const instance = await instanceRepository.findByOwnerUserId(user.id);
  if (!instance) throw new AppError('No WhatsApp instance is linked to this account', 409);

  req.instance = instance;
  next();
};