import crypto from 'node:crypto';

export const SESSION_COOKIE = 'emi_session';
export const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60;

export const createSessionToken = () => crypto.randomBytes(32).toString('base64url');
export const hashSessionToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

export function getSessionToken(req) {
  const cookie = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return cookie?.slice(SESSION_COOKIE.length + 1) || null;
}

export function setSessionCookie(req, res, token) {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${SESSION_TTL_SECONDS}${secure}`
  );
}

export function clearSessionCookie(req, res) {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0${secure}`
  );
}
