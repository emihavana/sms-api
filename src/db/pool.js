
import pg from 'pg';
import { config } from '../config/index.js';

// One shared pool for the whole app. Connections are reused between requests.
export const pool = new pg.Pool({
  ...config.db,
  max: 10,
});