import crypto from 'node:crypto';
import { config } from '../config/index.js';
import { AppError } from '../utils/AppError.js';

const COOKIE = 'admin_session';
const SESSION_MS = 12 * 60 * 60 * 1000; // 12 hours

// Random on every boot, so restarting the server logs the admin out.
// Fine for a single admin, and nothing secret is stored on disk.
const secret = crypto.randomBytes(32);

const sign = (payload) =>
  crypto.createHmac('sha256', secret).update(payload).digest('base64url');

// Hash both sides first so they have equal length, then compare in
// constant time. This stops timing tricks that guess the password.
export function passwordMatches(input) {
  const a = crypto.createHash('sha256').update(String(input)).digest();
  const b = crypto.createHash('sha256').update(config.admin.password).digest();
  return crypto.timingSafeEqual(a, b);
}

// The session is a cookie holding "<expiry>.<signature>". The server
// keeps no session table: it just checks the signature and the expiry.
//  - httpOnly: page JavaScript cannot read it (limits XSS damage)
//  - sameSite strict: other websites cannot make the browser send it (CSRF)
//  - secure in production: only travels over HTTPS
export function startSession(res) {
  const payload = String(Date.now() + SESSION_MS);
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.env === 'production',
    maxAge: SESSION_MS,
    path: '/admin',
  });
}

export const endSession = (res) => res.clearCookie(COOKIE, { path: '/admin' });

// Tiny cookie reader, so we don't need the cookie-parser package
function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}

export const adminAuth = (req, res, next) => {
  const [payload, sig] = (readCookie(req, COOKIE) || '').split('.');
  if (payload && sig) {
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(sig);
    const valid = given.length === expected.length && crypto.timingSafeEqual(given, expected);
    if (valid && Number(payload) > Date.now()) return next();
  }
  throw new AppError('Not logged in', 401);
};