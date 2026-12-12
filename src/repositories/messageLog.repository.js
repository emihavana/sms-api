import { pool } from '../db/pool.js';

export const messageLogRepository = {
  async create({ instanceId, direction, phone, type, status }) {
    await pool.execute(
      'INSERT INTO message_log (instance_id, direction, phone, type, status) VALUES (?, ?, ?, ?, ?)',
      [instanceId, direction, phone, type, status]
    );
  },
    // Newest first. query() instead of execute(): MySQL 8 rejects a
  // placeholder in LIMIT for prepared statements.
  async findRecent(instanceId, limit = 50) {
    const [rows] = await pool.query(
      `SELECT direction, phone, type, status, created_at AS createdAt
       FROM message_log WHERE instance_id = ? ORDER BY id DESC LIMIT ?`,
      [instanceId, Number(limit)]
    );
    return rows;
  },

  // { instanceId: { sent, failed, received } } for the last 24 hours
  async countsLast24h() {
    const [rows] = await pool.query(
      `SELECT instance_id, direction, status, COUNT(*) AS c
       FROM message_log WHERE created_at >= NOW() - INTERVAL 1 DAY
       GROUP BY instance_id, direction, status`
    );
    const result = {};
    for (const r of rows) {
      const s = (result[r.instance_id] ??= { sent: 0, failed: 0, received: 0 });
      if (r.direction === 'in') s.received += r.c;
      else if (r.status === 'failed') s.failed += r.c;
      else s.sent += r.c;
    }
    return result;
  },
};