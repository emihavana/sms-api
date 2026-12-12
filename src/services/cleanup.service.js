import { config } from '../config/index.js';
import { instanceRepository } from '../repositories/instance.repository.js';
import { getStatusOrNull, removeInstance } from './instanceManager.js';
import { logger } from '../utils/logger.js';

async function cleanupStaleSignups() {
  const ids = await instanceRepository.findStaleSignups(config.signup.unlinkedTtlHours);
  for (const id of ids) {
    if (getStatusOrNull(id)?.connected) continue;
    try {
      await instanceRepository.remove(id);
      await removeInstance(id);
      logger.info({ instance: id }, 'Removed stale unlinked signup');
    } catch (err) {
      logger.error({ instance: id, err: err.message }, 'Could not remove stale signup');
    }
  }
}

export function startSignupCleanup() {
  const timer = setInterval(() => {
    cleanupStaleSignups().catch((err) =>
      logger.error({ err: err.message }, 'Signup cleanup failed')
    );
  }, 60 * 60 * 1000);
  timer.unref();
}
