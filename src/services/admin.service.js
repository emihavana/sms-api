import crypto from 'node:crypto';
import { instanceRepository } from '../repositories/instance.repository.js';
import { messageLogRepository } from '../repositories/messageLog.repository.js';
import {
  startInstance,
  removeInstance,
  logoutInstance,
  getStatus,
  getStatusOrNull,
  getQrDataUrl,
} from './instanceManager.js';
import { generateApiKey, hashApiKey } from '../utils/apiKey.js';
import { AppError } from '../utils/AppError.js';

const NOT_RUNNING = { connected: false, status: 'stopped', phone: null };
const NO_STATS = { sent: 0, failed: 0, received: 0 };

// Every instance-specific action starts with this check
async function assertExists(id) {
  if (!(await instanceRepository.exists(id))) throw new AppError('Instance not found', 404);
}

export const adminService = {
  // Database rows (name, webhook) merged with live state from memory
  async list() {
    const [rows, counts] = await Promise.all([
      instanceRepository.findAllDetailed(),
      messageLogRepository.countsLast24h(),
    ]);
    return rows.map((row) => ({
      ...row,
      ...(getStatusOrNull(row.id) ?? NOT_RUNNING),
      stats: counts[row.id] ?? NO_STATS,
    }));
  },

  // Creates the row, then starts the socket right away, so no restart is needed
  async create({ name, id, status = 'created', ownerUserId = null }) {
    const instanceId = id || crypto.randomBytes(6).toString('hex');
    const apiKey = generateApiKey();
    try {
      await instanceRepository.create({
        id: instanceId,
        apiKeyHash: hashApiKey(apiKey),
        name,
        status,
        ownerUserId,
      });
    } catch (err) {
      if (err.code === '23505' && err.constraint === 'instances_pkey') {
        throw new AppError('An instance with this id already exists', 409);
      }
      throw err;
    }
    await startInstance(instanceId);
    // The only time the plain key exists. It is never stored.
    return { id: instanceId, name, apiKey };
  },

  async setWebhook(id, webhookUrl) {
    await assertExists(id);
    await instanceRepository.updateWebhook(id, webhookUrl || null);
  },

  // The old key stops working immediately
  async regenerateKey(id) {
    const apiKey = generateApiKey();
    if (!(await instanceRepository.updateApiKeyHash(id, hashApiKey(apiKey)))) {
      throw new AppError('Instance not found', 404);
    }
    return { id, apiKey };
  },

  async qr(id) {
    await assertExists(id);
    const { connected, status } = getStatus(id);
    if (connected) return { connected: true, status, qr: null };
    return { connected: false, status, qr: await getQrDataUrl(id) };
  },

  async unlink(id) {
    await assertExists(id);
    await logoutInstance(id);
  },

  async remove(id) {
    await assertExists(id);
    await instanceRepository.remove(id);
    await removeInstance(id);
  },

  async messages(id) {
    await assertExists(id);
    return messageLogRepository.findRecent(id, 50);
  },
};