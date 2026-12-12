import pino from 'pino';
import { config } from '../config/index.js';

// App logger. Authorization headers and key fields are redacted in case
// a request object is ever logged by mistake.
export const logger = pino({
  level: config.logLevel,
  redact: ['req.headers.authorization', 'apiKey', '*.apiKey', '*.api_key'],
});

// Handed to Baileys. Its logs are huge and can include session details.
export const baileysLogger = pino({ level: 'silent' });