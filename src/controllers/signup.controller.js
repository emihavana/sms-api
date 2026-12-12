import { config } from '../config/index.js';
import { instanceRepository } from '../repositories/instance.repository.js';
import { adminService } from '../services/admin.service.js';
import { safeEqual } from '../utils/safeEqual.js';
import { AppError } from '../utils/AppError.js';

export const signupController = {
  config(req, res) {
    res.json({
      success: true,
      enabled: config.signup.enabled,
      requiresCode: Boolean(config.signup.code),
    });
  },

  async create(req, res) {
    if (!config.signup.enabled) throw new AppError('Signup is disabled', 403);
    if (config.signup.code && !safeEqual(req.body.code ?? '', config.signup.code)) {
      throw new AppError('Invalid invite code', 403);
    }
    if ((await instanceRepository.count()) >= config.signup.maxInstances) {
      throw new AppError('Signup is currently full', 503);
    }

    const { apiKey } = await adminService.create({ name: req.body.name, status: 'signup' });
    res.status(201).json({ success: true, apiKey });
  },
};
