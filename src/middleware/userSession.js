import { userRepository } from '../repositories/user.repository.js';
import { getSessionToken, hashSessionToken } from '../utils/session.js';
import { AppError } from '../utils/AppError.js';

export const userSession = async (req, res, next) => {
  const token = getSessionToken(req);
  if (!token) throw new AppError('Sign in required', 401);

  const user = await userRepository.findBySessionTokenHash(hashSessionToken(token));
  if (!user) throw new AppError('Sign in required', 401);

  req.user = user;
  req.sessionToken = token;
  next();
};
