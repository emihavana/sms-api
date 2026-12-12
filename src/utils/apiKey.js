import crypto from 'node:crypto';

// 32 random bytes = 256 bits of entropy. The "wa_" prefix only makes keys
// easy to recognise in logs or when someone pastes one by mistake.
export const generateApiKey = () => 'wa_' + crypto.randomBytes(32).toString('hex');

// A fast hash (SHA-256) is fine here. Slow hashes like bcrypt protect weak,
// human-chosen passwords, but these keys are random and unguessable.
// A fast hash also lets us find the instance with one indexed lookup.
export const hashApiKey = (key) =>
  crypto.createHash('sha256').update(key).digest('hex');