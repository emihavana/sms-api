import { getStatus, getQrDataUrl, logoutInstance } from '../services/instanceManager.js';
import { adminService } from '../services/admin.service.js';

export const instanceController = {
  status(req, res) {
    res.json({ success: true, ...getStatus(req.instance.id) });
  },

  async qr(req, res) {
    const { connected, status } = getStatus(req.instance.id);
    if (connected) {
      return res.json({ success: true, connected: true });
    }
    // qr is null for a moment while the socket starts, so clients should
    // poll this endpoint every few seconds until it is filled.
    const qr = await getQrDataUrl(req.instance.id);
    res.json({ success: true, connected: false, status, qr });
  },

  async logout(req, res) {
    await logoutInstance(req.instance.id);
    // The session is deleted and the instance restarts with a fresh QR,
    // so the same API key can be used to link a new number.
    res.json({ success: true, message: 'Logged out' });
  },

  async destroy(req, res) {
    await adminService.remove(req.instance.id);
    res.json({ success: true });
  },
};