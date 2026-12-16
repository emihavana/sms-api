import app from './app.js';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { pool } from './db/pool.js';
import { initializeDatabase } from './db/initialize.js';
import { instanceRepository } from './repositories/instance.repository.js';
import { startInstance, stopAll } from './services/instanceManager.js';
import { startSignupCleanup } from './services/cleanup.service.js';

// Fail fast if PostgreSQL is unreachable or the password is wrong
await pool.query('SELECT 1');
await initializeDatabase();

// Start every saved instance. One at a time, so a server with many numbers
// doesn't open all WhatsApp connections in the same second.
for (const { id } of await instanceRepository.findAll()) {
  await startInstance(id);
}

const server = app.listen(config.port, config.host, () => {
  logger.info(`Server listening on ${config.host}:${config.port}`);
  startSignupCleanup();
});

// PM2 sends SIGINT/SIGTERM on restart: close sockets, HTTP and DB cleanly
const shutdown = (signal) => {
  logger.info(`${signal} received, shutting down`);
  stopAll();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Keep the process alive if a stray error slips through
process.on('unhandledRejection', (reason) => {
  logger.error({ reason: String(reason) }, 'Unhandled rejection');
});
process.on('uncaughtException', (err) => {
  logger.error({ err: err.message }, 'Uncaught exception');
});