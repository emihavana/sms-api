import { config } from '../config/index.js';
import { AppError } from './AppError.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const randomBetween = (min, max) => {
  const hi = Math.max(min, max); // guards against a swapped .env value
  return Math.floor(min + Math.random() * (hi - min + 1));
};

// instanceId -> { tail, pending, lastEnd }
// tail:    promise of the last queued send, so the next one waits for it
// pending: how many sends are waiting or running
// lastEnd: when the previous send finished
const queues = new Map();

// Runs `task` (a send) after the earlier sends of the same instance,
// leaving a random pause between two sends. Different instances do not
// slow each other down.
export function enqueueSend(instanceId, task) {
  let q = queues.get(instanceId);
  if (!q) {
    q = { tail: Promise.resolve(), pending: 0, lastEnd: 0 };
    queues.set(instanceId, q);
  }

  // Each waiting request keeps an HTTP connection open, so cap the line.
  // Better a clear 429 than hundreds of requests timing out.
  if (q.pending >= config.sendDelay.maxQueue) {
    throw new AppError('Too many messages waiting, slow down', 429);
  }
  q.pending++;

  const run = async () => {
    try {
      // The pause is measured from the end of the previous send. If your
      // system already waits between calls, no extra delay is added.
      // The first send after a restart (lastEnd = 0) goes out immediately.
      const pause = randomBetween(config.sendDelay.minMs, config.sendDelay.maxMs);
      const wait = q.lastEnd + pause - Date.now();
      if (q.lastEnd && wait > 0) await sleep(wait);
      return await task();
    } finally {
      q.lastEnd = Date.now();
      q.pending--;
    }
  };

  const result = q.tail.then(run);
  // A failed send must not block the sends behind it
  q.tail = result.catch(() => {});
  return result;
}