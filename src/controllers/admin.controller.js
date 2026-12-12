import { adminService } from '../services/admin.service.js';
import { passwordMatches, startSession, endSession } from '../middleware/adminAuth.js';
import { AppError } from '../utils/AppError.js';

export const adminController = {
  login(req, res) {
    if (!passwordMatches(req.body.password)) throw new AppError('Wrong password', 401);
    startSession(res);
    res.json({ success: true });
  },

  logout(req, res) {
    endSession(res);
    res.json({ success: true });
  },

  async list(req, res) {
    res.json({ success: true, instances: await adminService.list() });
  },

  async create(req, res) {
    res.status(201).json({ success: true, ...(await adminService.create(req.body)) });
  },

  async update(req, res) {
    await adminService.setWebhook(req.params.id, req.body.webhookUrl);
    res.json({ success: true });
  },

  async remove(req, res) {
    await adminService.remove(req.params.id);
    res.json({ success: true });
  },

  async qr(req, res) {
    res.json({ success: true, ...(await adminService.qr(req.params.id)) });
  },

  async unlink(req, res) {
    await adminService.unlink(req.params.id);
    res.json({ success: true });
  },

  async regenerateKey(req, res) {
    res.json({ success: true, ...(await adminService.regenerateKey(req.params.id)) });
  },

  async messages(req, res) {
    res.json({ success: true, messages: await adminService.messages(req.params.id) });
  },
};