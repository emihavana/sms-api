import { config } from '../config/index.js';
import { accountService } from '../services/account.service.js';
import { setSessionCookie } from '../utils/session.js';

export const signupController = {
  config(req, res) {
    res.json({
      success: true,
      enabled: config.signup.enabled,
      requiresCode: Boolean(config.signup.code),
    });
  },

  async create(req, res) {
    const result = await accountService.signup(req.body);
    setSessionCookie(req, res, result.token);
    res.status(201).json({ success: true, user: result.user });
  },
};
