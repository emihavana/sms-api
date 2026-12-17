import { pool } from '../db/pool.js';

// Parameterized queries prevent SQL injection.
export const instanceRepository = {
  async create({ id, apiKeyHash, name, webhookUrl = null, status = 'created', ownerUserId = null }) {
    await pool.query(
      'INSERT INTO instances (id, api_key_hash, name, webhook_url, status, owner_user_id) VALUES ($1, $2, $3, $4, $5, $6)',
      [id, apiKeyHash, name, webhookUrl, status, ownerUserId]
    );
  },

  // Used by the auth middleware. Deliberately does NOT select api_key_hash,
  // so the hash can never leak into a request object or a response.
  async findByApiKeyHash(hash) {
    const { rows } = await pool.query(
      'SELECT id, name, webhook_url AS "webhookUrl" FROM instances WHERE api_key_hash = $1',
      [hash]
    );
    return rows[0] ?? null;
  },

  async findByOwnerUserId(ownerUserId) {
    const { rows } = await pool.query(
      'SELECT id, name, webhook_url AS "webhookUrl" FROM instances WHERE owner_user_id = $1',
      [ownerUserId]
    );
    return rows[0] ?? null;
  },

  async claimByApiKeyHash(hash, ownerUserId) {
    const { rows } = await pool.query(
      `UPDATE instances
       SET owner_user_id = $2
       WHERE api_key_hash = $1 AND owner_user_id IS NULL
       RETURNING id, name, webhook_url AS "webhookUrl"`,
      [hash, ownerUserId]
    );
    return rows[0] ?? null;
  },

  // Used at boot to start every instance
  async findAll() {
    const { rows } = await pool.query('SELECT id, name FROM instances');
    return rows;
  },

  // Read on every incoming message, so changing webhook_url in the
  // database takes effect immediately, with no server restart.
  async findWebhookUrl(id) {
    const { rows } = await pool.query(
      'SELECT webhook_url AS "webhookUrl" FROM instances WHERE id = $1',
      [id]
    );
    return rows[0]?.webhookUrl ?? null;
  },

  // For the dashboard list. Never selects api_key_hash.
  async findAllDetailed() {
    const { rows } = await pool.query(
      'SELECT id, name, webhook_url AS "webhookUrl", created_at AS "createdAt" FROM instances ORDER BY created_at'
    );
    return rows;
  },

  async exists(id) {
    const { rows } = await pool.query('SELECT 1 FROM instances WHERE id = $1', [id]);
    return rows.length > 0;
  },

  async count() {
    const { rows } = await pool.query('SELECT COUNT(*) AS count FROM instances');
    return Number(rows[0].count);
  },

  async markLinked(id) {
    await pool.query(
      "UPDATE instances SET status = 'linked' WHERE id = $1 AND status = 'signup'",
      [id]
    );
  },

  async findStaleSignups(hours) {
    const { rows } = await pool.query(
      "SELECT id FROM instances WHERE status = 'signup' AND created_at < NOW() - ($1::double precision * INTERVAL '1 hour')",
      [Number(hours)]
    );
    return rows.map(({ id }) => id);
  },

  // The write methods return true if a row was changed
  async updateWebhook(id, url) {
    const result = await pool.query('UPDATE instances SET webhook_url = $1 WHERE id = $2', [url, id]);
    return result.rowCount > 0;
  },

  async updateApiKeyHash(id, hash) {
    const result = await pool.query('UPDATE instances SET api_key_hash = $1 WHERE id = $2', [hash, id]);
    return result.rowCount > 0;
  },

  // message_log rows are deleted too (ON DELETE CASCADE in the schema)
  async remove(id) {
    const result = await pool.query('DELETE FROM instances WHERE id = $1', [id]);
    return result.rowCount > 0;
  },
};