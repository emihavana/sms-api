import { accountService } from '../services/account.service.js';
import {
  clearSessionCookie,
  getSessionToken,
  setSessionCookie,
} from '../utils/session.js';

export const accountController = {
  async signup(req, res) {
    const result = await accountService.signup(req.body);
    setSessionCookie(req, res, result.token);
    res.status(201).json({ success: true, user: result.user });
  },

  async login(req, res) {
    const result = await accountService.login(req.body);
    setSessionCookie(req, res, result.token);
    res.json({ success: true, user: result.user });
  },

  async logout(req, res) {
    await accountService.logout(getSessionToken(req));
    clearSessionCookie(req, res);
    res.json({ success: true });
  },

  async session(req, res) {
    res.json({ success: true, ...(await accountService.getSession(req.user)) });
  },

  async createInstance(req, res) {
    const result = await accountService.createInstance(req.user.id, req.body.name);
    res.status(201).json({ success: true, ...result });
  },

  async claimInstance(req, res) {
    const instance = await accountService.claimInstance(req.user.id, req.body.apiKey);
    res.json({ success: true, instance });
  },
};