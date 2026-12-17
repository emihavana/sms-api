import { config } from '../config/index.js';
import { instanceRepository } from '../repositories/instance.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { adminService } from './admin.service.js';
import { hashApiKey } from '../utils/apiKey.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { createSessionToken, hashSessionToken, SESSION_TTL_SECONDS } from '../utils/session.js';
import { safeEqual } from '../utils/safeEqual.js';
import { AppError } from '../utils/AppError.js';

const sessionExpiry = () => new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
const publicUser = ({ id, email, name }) => ({ id, email, name });

async function createSession(userId) {
  const token = createSessionToken();
  await userRepository.createSession(userId, hashSessionToken(token), sessionExpiry());
  return token;
}

export const accountService = {
  async signup({ name, email, password, code }) {
    if (!config.signup.enabled) throw new AppError('Signup is disabled', 403);
    if (config.signup.code && !safeEqual(code ?? '', config.signup.code)) {
      throw new AppError('Invalid invite code', 403);
    }

    const token = createSessionToken();
    try {
      const user = await userRepository.create({
        email,
        name,
        passwordHash: await hashPassword(password),
        sessionTokenHash: hashSessionToken(token),
        expiresAt: sessionExpiry(),
      });
      return { user: publicUser(user), token };
    } catch (error) {
      if (error.code === '23505') throw new AppError('An account with this email already exists', 409);
      throw error;
    }
  },

  async login({ email, password }) {
    const user = await userRepository.findByEmail(email);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new AppError('Invalid email or password', 401);
    }
    return { user: publicUser(user), token: await createSession(user.id) };
  },

  async logout(token) {
    if (token) await userRepository.deleteSession(hashSessionToken(token));
  },

  async getSession(user) {
    const instance = await instanceRepository.findByOwnerUserId(user.id);
    return { user: publicUser(user), instance };
  },

  async createInstance(userId, name) {
    if (await instanceRepository.findByOwnerUserId(userId)) {
      throw new AppError('This account already has an instance', 409);
    }
    if ((await instanceRepository.count()) >= config.signup.maxInstances) {
      throw new AppError('Signup is currently full', 503);
    }
    try {
      return await adminService.create({ name, status: 'signup', ownerUserId: userId });
    } catch (error) {
      if (error.code === '23505' && error.constraint === 'idx_instances_owner_user_id') {
        throw new AppError('This account already has an instance', 409);
      }
      throw error;
    }
  },

  async claimInstance(userId, apiKey) {
    if (await instanceRepository.findByOwnerUserId(userId)) {
      throw new AppError('This account already has an instance', 409);
    }
    try {
      const instance = await instanceRepository.claimByApiKeyHash(hashApiKey(apiKey), userId);
      if (!instance) throw new AppError('Instance key is invalid or already claimed', 404);
      return instance;
    } catch (error) {
      if (error.code === '23505') throw new AppError('This account already has an instance', 409);
      throw error;
    }
  },
};
