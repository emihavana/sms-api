import crypto from 'node:crypto';
import { instanceRepository } from '../src/repositories/instance.repository.js';
import { pool } from '../src/db/pool.js';
import { generateApiKey, hashApiKey } from '../src/utils/apiKey.js';

// Usage: npm run create-instance -- "Milk reports" [optional-id]
const [name, customId] = process.argv.slice(2);

if (!name) {
  console.error('Usage: npm run create-instance -- "<name>" [id]');
  process.exit(1);
}

// A custom id lets you reuse an existing session folder (e.g. ./auth/test)
// so you don't have to scan the QR again.
const id = customId || crypto.randomBytes(6).toString('hex');
if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
  console.error('id may only contain letters, numbers, - and _');
  process.exit(1);
}

const apiKey = generateApiKey();

try {
  await instanceRepository.create({ id, apiKeyHash: hashApiKey(apiKey), name });
  console.log('\nInstance created');
  console.log(`  id:      ${id}`);
  console.log(`  API key: ${apiKey}`);
  console.log('\nSave the key now. It is not stored and cannot be shown again.\n');
} catch (err) {
  console.error(err.code === 'ER_DUP_ENTRY' ? `Instance id "${id}" already exists` : err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}