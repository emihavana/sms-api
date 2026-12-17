import { pool } from '../db/pool.js';

export const userRepository = {
  async create({ email, name, passwordHash, sessionTokenHash, expiresAt }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        'INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id, email, name',
        [email, name, passwordHash]
      );
      const user = rows[0];
      await client.query(
        'INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [sessionTokenHash, user.id, expiresAt]
      );
      await client.query('COMMIT');
      return user;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async findByEmail(email) {
    const { rows } = await pool.query(
      'SELECT id, email, name, password_hash AS "passwordHash" FROM users WHERE LOWER(email) = LOWER($1)',
      [email]
    );
    return rows[0] ?? null;
  },

  async findBySessionTokenHash(tokenHash) {
    const { rows } = await pool.query(
      `SELECT users.id, users.email, users.name
       FROM user_sessions
       JOIN users ON users.id = user_sessions.user_id
       WHERE user_sessions.token_hash = $1 AND user_sessions.expires_at > NOW()`,
      [tokenHash]
    );
    return rows[0] ?? null;
  },

  async createSession(userId, tokenHash, expiresAt) {
    await pool.query(
      'INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [tokenHash, userId, expiresAt]
    );
  },

  async deleteSession(tokenHash) {
    await pool.query('DELETE FROM user_sessions WHERE token_hash = $1', [tokenHash]);
  },
};
