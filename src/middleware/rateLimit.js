import rateLimit from 'express-rate-limit';
import { config } from '../config/index.js';

// Must run AFTER auth, because the bucket is chosen by req.instance.id.
// Keyed per instance, not per IP: all your requests come from one server,
// so an IP-based limit would mix every instance together.
export const sendLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.max,
  keyGenerator: (req) => req.instance.id,
  standardHeaders: 'draft-7', // adds RateLimit headers; 429 also gets Retry-After
  legacyHeaders: false,
  // Same JSON shape as every other error
  handler: (req, res) => {
    res.status(429).json({ error: 'Too many requests, slow down' });
  },
});