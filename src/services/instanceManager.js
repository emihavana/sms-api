import fs from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { handleIncoming } from './webhook.service.js';
import makeWASocket, {
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason,
} from '@whiskeysockets/baileys';
import { config } from '../config/index.js';
import { instanceRepository } from '../repositories/instance.repository.js';
import { baileysLogger, logger } from '../utils/logger.js';
import { AppError } from '../utils/AppError.js';

const RECONNECT_DELAY_MS = 3000;

// instanceId -> { id, sock, status, qr, stopped, resetting, retryTimer }
// Lives in memory for the whole process, like a singleton service.
const instances = new Map();

// The id becomes a folder name, so only allow safe characters.
// This blocks path tricks like "../../etc".
const assertSafeId = (id) => {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new AppError('Invalid instance id', 400);
  }
};

const sessionPath = (id) => path.join(config.authDir, id);

// Opens (or re-opens) the WhatsApp connection for one instance.
async function connect(entry) {
  const { state, saveCreds } = await useMultiFileAuthState(sessionPath(entry.id));

  // WhatsApp rejects clients that report an outdated protocol version,
  // so ask Baileys for the current one on each connect.
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: baileysLogger,
  });
  entry.sock = sock;
  entry.status = 'connecting';

  // Baileys refreshes keys and credentials often. If we skip this, the
  // session breaks after the next restart and the QR must be scanned again.
  sock.ev.on('creds.update', saveCreds);
    // New messages from WhatsApp. The handler catches its own errors,
  // so the extra .catch is only a safety net for this event listener.
  sock.ev.on('messages.upsert', (upsert) => {
    handleIncoming(entry.id, upsert).catch((err) =>
      logger.error({ instance: entry.id, err: err.message }, 'Webhook handler crashed')
    );
  });

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    // A new QR arrives every ~20s until scanned. Keep only the latest.
    if (qr) {
      entry.qr = qr;
      entry.status = 'waiting_qr';
    }

    if (connection === 'open') {
      entry.status = 'connected';
      entry.qr = null;
      logger.info({ instance: entry.id }, 'Instance connected');
      instanceRepository.markLinked(entry.id).catch((err) =>
        logger.error({ instance: entry.id, err: err.message }, 'Could not mark signup as linked')
      );
    }

    if (connection === 'close') {
      entry.status = 'disconnected';
      entry.qr = null;
      if (entry.stopped) return; // we closed it on purpose (shutdown)

      const code = lastDisconnect?.error?.output?.statusCode;

      if (code === DisconnectReason.loggedOut) {
        // The number was unlinked (from the phone or via /logout).
        // The saved session is now useless: delete it and start clean,
        // so a fresh QR becomes available for re-linking.
        logger.warn({ instance: entry.id }, 'Logged out, clearing session');
        await resetSession(entry);
      } else {
        // Any other reason (network drop, restart request, etc.).
        // After the first QR scan WhatsApp always asks for one restart,
        // which also passes through here, so this is normal.
        logger.info({ instance: entry.id, code }, 'Connection closed, reconnecting');
        scheduleReconnect(entry);
      }
    }
  });
}

// Reconnect after a short pause. The timer guard prevents two reconnects
// from running at once if close events arrive twice.
function scheduleReconnect(entry, delay = RECONNECT_DELAY_MS) {
  if (entry.retryTimer || entry.stopped) return;
  entry.retryTimer = setTimeout(async () => {
    entry.retryTimer = null;
    try {
      await connect(entry);
    } catch (err) {
      logger.error({ instance: entry.id, err: err.message }, 'Reconnect failed');
      scheduleReconnect(entry); // keep trying
    }
  }, delay);
}

// Delete the saved session and begin again from a fresh QR.
// The `resetting` flag makes this safe to call twice (logout + close event).
async function resetSession(entry) {
  if (entry.resetting) return;
  entry.resetting = true;
  entry.status = 'logged_out';
  entry.qr = null;
  await fs.rm(sessionPath(entry.id), { recursive: true, force: true });
  setTimeout(() => {
    entry.resetting = false;
    scheduleReconnect(entry, 0);
  }, 1000);
}

// ---- Public API of the manager ----

// Start an instance (used at boot and when a new instance is created).
export async function startInstance(id) {
  assertSafeId(id);
  if (instances.has(id)) return; // already running

  const entry = {
    id,
    sock: null,
    status: 'connecting',
    qr: null,
    stopped: false,
    resetting: false,
    retryTimer: null,
  };
  instances.set(id, entry);

  try {
    await connect(entry);
  } catch (err) {
    logger.error({ instance: id, err: err.message }, 'Start failed, will retry');
    scheduleReconnect(entry);
  }
}

const getEntry = (id) => {
  const entry = instances.get(id);
  if (!entry) throw new AppError('Instance not found', 404);
  return entry;
};

export function getStatus(id) {
  const entry = getEntry(id);
  // sock.user.id looks like "254712345678:12@s.whatsapp.net".
  // Keep only the number part.
  const phone = entry.sock?.user?.id?.split(':')[0]?.split('@')[0] ?? null;
  return {
    connected: entry.status === 'connected',
    status: entry.status,
    phone: entry.status === 'connected' ? phone : null,
  };
}

// Returns the QR as an image data URL, or null if already connected / not ready
export async function getQrDataUrl(id) {
  const entry = getEntry(id);
  if (!entry.qr) return null;
  return QRCode.toDataURL(entry.qr);
}

// Used by the send endpoints. Fails clearly if the number is not linked.
export function getConnectedSocket(id) {
  const entry = getEntry(id);
  if (entry.status !== 'connected' || !entry.sock) {
    throw new AppError('Instance is not connected', 409);
  }
  return entry.sock;
}

// Unlink the number. Baileys tells WhatsApp to drop this linked device,
// then the 'close' event (loggedOut) deletes the session folder.
export async function logoutInstance(id) {
  const entry = getEntry(id);
  try {
    await entry.sock.logout();
  } catch {
    // Not connected, so there is nobody to tell. Just wipe the session.
    await resetSession(entry);
  }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Like getStatus, but returns null instead of throwing 404.
// The dashboard lists instances from the database, and one may not be running.
export function getStatusOrNull(id) {
  return instances.has(id) ? getStatus(id) : null;
}

// Stop an instance for good: unlink it from WhatsApp, close the socket,
// forget it, and delete its saved session.
export async function removeInstance(id) {
  assertSafeId(id);
  const entry = instances.get(id);
  if (entry) {
    // `stopped` makes the close handler skip the automatic reconnect
    entry.stopped = true;
    clearTimeout(entry.retryTimer);
    try {
      // logout() can hang if the socket is dead, so give up after 5 seconds
      await Promise.race([entry.sock?.logout(), sleep(5000)]);
    } catch {
      // Not connected, so there is no linked device to remove
    }
    entry.sock?.end(undefined);
    instances.delete(id);
    // Let any last credentials write finish before deleting the folder
    await sleep(500);
  }
  await fs.rm(sessionPath(id), { recursive: true, force: true });
}

// Close everything on server shutdown without triggering reconnects
export function stopAll() {
  for (const entry of instances.values()) {
    entry.stopped = true;
    clearTimeout(entry.retryTimer);
    entry.sock?.end(undefined);
  }
}