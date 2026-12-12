import { pool } from '../db/pool.js';

// Prepared statements (the ? placeholders) prevent SQL injection.
export const instanceRepository = {
  async create({ id, apiKeyHash, name, webhookUrl = null, status = 'created' }) {
    await pool.execute(
      'INSERT INTO instances (id, api_key_hash, name, webhook_url, status) VALUES (?, ?, ?, ?, ?)',
      [id, apiKeyHash, name, webhookUrl, status]
    );
  },

  // Used by the auth middleware. Deliberately does NOT select api_key_hash,
  // so the hash can never leak into a request object or a response.
  async findByApiKeyHash(hash) {
    const [rows] = await pool.execute(
      'SELECT id, name, webhook_url AS webhookUrl FROM instances WHERE api_key_hash = ?',
      [hash]
    );
    return rows[0] ?? null;
  },

  // Used at boot to start every instance
  async findAll() {
    const [rows] = await pool.execute('SELECT id, name FROM instances');
    return rows;
  },
    // Read on every incoming message, so changing webhook_url in the
  // database takes effect immediately, with no server restart.
  async findWebhookUrl(id) {
    const [rows] = await pool.execute(
      'SELECT webhook_url AS webhookUrl FROM instances WHERE id = ?',
      [id]
    );
    return rows[0]?.webhookUrl ?? null;
  },
    // For the dashboard list. Never selects api_key_hash.
  async findAllDetailed() {
    const [rows] = await pool.execute(
      'SELECT id, name, webhook_url AS webhookUrl, created_at AS createdAt FROM instances ORDER BY created_at'
    );
    return rows;
  },

  async exists(id) {
    const [rows] = await pool.execute('SELECT 1 FROM instances WHERE id = ?', [id]);
    return rows.length > 0;
  },

  async count() {
    const [rows] = await pool.execute('SELECT COUNT(*) AS count FROM instances');
    return Number(rows[0].count);
  },

  async markLinked(id) {
    await pool.execute(
      "UPDATE instances SET status = 'linked' WHERE id = ? AND status = 'signup'",
      [id]
    );
  },

  async findStaleSignups(hours) {
    const [rows] = await pool.query(
      "SELECT id FROM instances WHERE status = 'signup' AND created_at < NOW() - INTERVAL ? HOUR",
      [Number(hours)]
    );
    return rows.map(({ id }) => id);
  },

  // The write methods return true if a row was changed
  async updateWebhook(id, url) {
    const [res] = await pool.execute('UPDATE instances SET webhook_url = ? WHERE id = ?', [url, id]);
    return res.affectedRows > 0;
  },

  async updateApiKeyHash(id, hash) {
    const [res] = await pool.execute('UPDATE instances SET api_key_hash = ? WHERE id = ?', [hash, id]);
    return res.affectedRows > 0;
  },

  // message_log rows are deleted too (ON DELETE CASCADE in the schema)
  async remove(id) {
    const [res] = await pool.execute('DELETE FROM instances WHERE id = ?', [id]);
    return res.affectedRows > 0;
  },
};