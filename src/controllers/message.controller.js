import { messageService } from '../services/message.service.js';

export const messageController = {
  async sendText(req, res) {
    const id = await messageService.sendText(req.instance.id, req.body);
    res.json({ success: true, id });
  },

  async sendMedia(req, res) {
    const id = await messageService.sendMedia(req.instance.id, req.body);
    res.json({ success: true, id });
  },

  async checkNumber(req, res) {
    const result = await messageService.checkNumber(req.instance.id, req.body.number);
    res.json({ success: true, ...result });
  },
};