import { getConnectedSocket } from './instanceManager.js';
import { messageLogRepository } from '../repositories/messageLog.repository.js';
import { toJid, jidToPhone } from '../utils/phone.js';
import { downloadMedia, decodeBase64 } from '../utils/media.js';
import { AppError } from '../utils/AppError.js';
import { enqueueSend } from '../utils/delay.js';
import { logger } from '../utils/logger.js';

// Only for documents with no mimetype given. WhatsApp uses it to pick the icon.
const MIME_BY_EXT = {
  pdf: 'application/pdf',
  csv: 'text/csv',
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// A failed log write must never make a successful send look like a failure
async function writeLog(entry) {
  try {
    await messageLogRepository.create(entry);
  } catch (err) {
    logger.error({ err: err.message }, 'Could not write message_log');
  }
}

// The one place that actually sends. Text and media both go through here,
// so logging, delay and error handling exist once.
async function send(instanceId, jid, type, content) {
  // Fail fast with a clear 409 before taking a place in the queue
  getConnectedSocket(instanceId);
  const phone = jidToPhone(jid);

  // One send at a time per instance, with a random pause in between.
  // Many messages in a row from one number look like spam to WhatsApp,
  // which is what gets numbers banned.
  return enqueueSend(instanceId, async () => {
    // Check again: the connection may have dropped while we waited in line
    const sock = getConnectedSocket(instanceId);
    try {
      const sent = await sock.sendMessage(jid, content);
      await writeLog({ instanceId, direction: 'out', phone, type, status: 'sent' });
      return sent.key.id;
    } catch (err) {
      await writeLog({ instanceId, direction: 'out', phone, type, status: 'failed' });
      // Reason stays in the server log. The client gets a generic message.
      logger.error({ instance: instanceId, err: err.message }, 'Send failed');
      throw new AppError('Failed to send message', 502);
    }
  });
}

export const messageService = {
  sendText(instanceId, { to, message }) {
    return send(instanceId, toJid(to), 'text', { text: message });
  },

  async sendMedia(instanceId, data) {
    const { to, type, url, base64, caption, fileName, mimetype } = data;

    // Cheap checks first, so we don't download a file for nothing
    getConnectedSocket(instanceId);
    const jid = toJid(to);

    let buffer;
    let contentType = null;
    if (url) {
      ({ buffer, contentType } = await downloadMedia(url));
    } else {
      buffer = decodeBase64(base64);
    }

    let content;
    switch (type) {
      case 'image':
        content = { image: buffer, caption };
        break;
      case 'video':
        content = { video: buffer, caption };
        break;
      case 'audio':
        content = { audio: buffer, mimetype: mimetype || 'audio/mpeg' };
        break;
      case 'document': {
        const name = fileName || 'file';
        const ext = name.split('.').pop().toLowerCase();
        content = {
          document: buffer,
          fileName: name,
          mimetype: mimetype || MIME_BY_EXT[ext] || contentType || 'application/octet-stream',
          caption,
        };
        break;
      }
    }
    return send(instanceId, jid, type, content);
  },

  async checkNumber(instanceId, number) {
    const sock = getConnectedSocket(instanceId);
    const jid = toJid(number);
    try {
      // Returns a list of { jid, exists }. Empty list means not on WhatsApp.
      const [result] = await sock.onWhatsApp(jid);
      return { number: jidToPhone(jid), exists: Boolean(result?.exists) };
    } catch (err) {
      logger.error({ instance: instanceId, err: err.message }, 'Number check failed');
      throw new AppError('Failed to check number', 502);
    }
  },
};