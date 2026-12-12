
import mysql from 'mysql2/promise';
import { config } from '../config/index.js';

// One shared pool for the whole app. Connections are reused between requests.
export const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
});