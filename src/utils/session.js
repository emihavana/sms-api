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

// Fails with a readable message when a call passes the arguments in the
// wrong order, instead of "res.setHeader is not a function".
function assertResponse(res, fnName) {
  if (typeof res?.setHeader !== 'function') {
    throw new Error(`${fnName}: expected the Express response as 2nd argument. Call it as ${fnName}(req, res, ...)`);
  }
}

// Usage: setSessionCookie(req, res, token)
export function setSessionCookie(req, res, token) {
  assertResponse(res, 'setSessionCookie');
  // req.secure is true behind Render's proxy only because the app sets
  // app.set('trust proxy', 1)
  const secure = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${SESSION_TTL_SECONDS}${secure}`
  );
}

// Usage: clearSessionCookie(req, res)
export function clearSessionCookie(req, res) {
  assertResponse(res, 'clearSessionCookie');
  const secure = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0${secure}`
  );
}