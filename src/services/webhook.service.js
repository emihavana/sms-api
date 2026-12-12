import { instanceRepository } from '../repositories/instance.repository.js';
import { messageLogRepository } from '../repositories/messageLog.repository.js';
import { jidToPhone } from '../utils/phone.js';
import { logger } from '../utils/logger.js';

const WEBHOOK_TIMEOUT_MS = 5000;

// WhatsApp wraps every message type in a different field.
// These are internal messages (encryption keys, deletes) that no one typed.
const SKIP_CONTENT = new Set(['protocolMessage', 'senderKeyDistributionMessage']);

// Pulls the readable text out of a message. Photos and documents carry
// their text in "caption". Returns null if there is no text.
function extractText(message) {
  return (
    message.conversation ??
    message.extendedTextMessage?.text ??
    message.imageMessage?.caption ??
    message.videoMessage?.caption ??
    message.documentMessage?.caption ??
    null
  );
}

// "conversation" / "extendedTextMessage" -> "text", "imageMessage" -> "image"
function extractType(message) {
  const key = Object.keys(message).find((k) => k !== 'messageContextInfo');
  if (!key) return 'unknown';
  if (key === 'conversation' || key === 'extendedTextMessage') return 'text';
  return key.replace(/Message$/, '').toLowerCase().slice(0, 20);
}

// messageTimestamp is a number, or a Long object on some versions.
// Result is Unix seconds.
function toUnixSeconds(ts) {
  if (ts && typeof ts.toNumber === 'function') return ts.toNumber();
  return Number(ts) || Math.floor(Date.now() / 1000);
}

// Sends one payload. Every failure is caught and logged, never thrown,
// so a broken customer server cannot affect WhatsApp or the API.
async function postWebhook(instanceId, url, payload) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    if (!res.ok) {
      logger.warn({ instance: instanceId, status: res.status }, 'Webhook returned an error status');
    }
  } catch (err) {
    // Log the reason only, not the URL (it may contain a secret token)
    logger.warn({ instance: instanceId, err: err.message }, 'Webhook delivery failed');
  }
}

// Called by instanceManager on every 'messages.upsert' event.
// Wrapped in try/catch because it runs inside an event listener:
// an uncaught error there would be an unhandled rejection.
export async function handleIncoming(instanceId, { messages, type }) {
  // 'notify' = a live new message. Other types ('append') are old history
  // that WhatsApp replays after reconnecting, and we must not re-send those.
  if (type !== 'notify') return;

  for (const msg of messages) {
    try {
      const jid = msg.key?.remoteJid;
      if (!jid || !msg.message) continue;
      if (msg.key.fromMe) continue;                       // sent by us
      if (jid.endsWith('@g.us')) continue;                // group chats
      if (jid === 'status@broadcast') continue;           // status updates

      const content = Object.keys(msg.message).find((k) => k !== 'messageContextInfo');
      if (SKIP_CONTENT.has(content)) continue;

      const messageType = extractType(msg.message);
      const phone = jidToPhone(jid);

      try {
        await messageLogRepository.create({
          instanceId, direction: 'in', phone, type: messageType, status: 'received',
        });
      } catch (err) {
        logger.error({ err: err.message }, 'Could not write message_log');
      }

      const webhookUrl = await instanceRepository.findWebhookUrl(instanceId);
      if (!webhookUrl) continue;

      await postWebhook(instanceId, webhookUrl, {
        event: 'message',
        instanceId,
        messageId: msg.key.id,
        from: phone,
        type: messageType,
        text: extractText(msg.message),
        timestamp: toUnixSeconds(msg.messageTimestamp),
      });
    } catch (err) {
      logger.error({ instance: instanceId, err: err.message }, 'Incoming message handling failed');
    }
  }
}