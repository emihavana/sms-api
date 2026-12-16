import { pool } from '../db/pool.js';

export const messageLogRepository = {
  async create({ instanceId, direction, phone, type, status }) {
    await pool.query(
      'INSERT INTO message_log (instance_id, direction, phone, type, status) VALUES ($1, $2, $3, $4, $5)',
      [instanceId, direction, phone, type, status]
    );
  },
  // Newest first.
  async findRecent(instanceId, limit = 50) {
    const { rows } = await pool.query(
      `SELECT direction, phone, type, status, created_at AS "createdAt"
       FROM message_log WHERE instance_id = $1 ORDER BY id DESC LIMIT $2`,
      [instanceId, Number(limit)]
    );
    return rows;
  },

  // { instanceId: { sent, failed, received } } for the last 24 hours
  async countsLast24h() {
    const { rows } = await pool.query(
      `SELECT instance_id, direction, status, COUNT(*) AS c
       FROM message_log WHERE created_at >= NOW() - INTERVAL '1 day'
       GROUP BY instance_id, direction, status`
    );
    const result = {};
    for (const r of rows) {
      const s = (result[r.instance_id] ??= { sent: 0, failed: 0, received: 0 });
      if (r.direction === 'in') s.received += Number(r.c);
      else if (r.status === 'failed') s.failed += Number(r.c);
      else s.sent += Number(r.c);
    }
    return result;
  },
};