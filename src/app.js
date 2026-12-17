import express from 'express';
import { fileURLToPath } from 'node:url';
import { config } from './config/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import v2Routes from './routes/v2.js';
import adminRoutes from './routes/admin.js';
import signupRoutes from './routes/signup.js';
import accountRoutes from './routes/account.js';

const app = express();

// Behind Nginx: trust the first proxy so req.ip is the real client IP
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use('/api', (req, res, next) => {
  res.set({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  next();
});

app.use((req, res, next) => {
  const path = req.path.toLowerCase().replace(/\/+$/, '');
  if (req.method === 'POST' && path === '/api/v2/send-media') return next();
  express.json({ limit: '100kb' })(req, res, next);
});

app.get('/health', (req, res) => {
  res.json({ success: true, uptime: process.uptime() });
});

app.use('/api/v2', v2Routes);
app.use('/api/signup', signupRoutes);
app.use('/api/account', accountRoutes);

const docsDirectory = fileURLToPath(new URL('./docs-ui', import.meta.url));
const docsSecurityHeaders = (req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
      "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  next();
};

app.use('/app', (req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
      "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  next();
});
app.use('/app', express.static(fileURLToPath(new URL('./client-ui', import.meta.url))));

app.get('/', docsSecurityHeaders, (req, res) => {
  res.sendFile(`${docsDirectory}/index.html`);
});
app.use('/docs', docsSecurityHeaders, express.static(docsDirectory));

// Dashboard: only exists when ADMIN_PASSWORD is set
if (config.admin.password) {
  // The page may only load its own script and style, talk to its own server,
  // and show data: images (the QR). It cannot be put in an iframe.
  app.use('/admin', (req, res, next) => {
    res.set({
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
        "connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use('/admin/api', adminRoutes);

  // Serves ONLY the admin-ui folder (3 files). Never point this at ./auth.
  app.use('/admin', express.static(fileURLToPath(new URL('./admin-ui', import.meta.url))));
}

app.use(notFound);
app.use(errorHandler); // must be registered last

export default app;