import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { adminAuth } from '../middleware/adminAuth.js';
import { validate } from '../middleware/validate.js';
import { adminController } from '../controllers/admin.controller.js';
import { AppError } from '../utils/AppError.js';
import {
  loginSchema,
  createInstanceSchema,
  updateInstanceSchema,
} from '../validators/admin.validators.js';

const router = Router();

// Responses can contain API keys, so browsers and proxies must never cache them
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Slows password guessing: 10 wrong attempts per 15 minutes per IP.
// Successful logins are not counted.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Too many attempts, try again later' }),
});

router.post('/login', loginLimiter, validate(loginSchema), adminController.login);
router.post('/logout', adminController.logout);

// Everything below needs a logged-in admin
router.use(adminAuth);

// Runs for every route with :id. Instance ids become folder names.
router.param('id', (req, res, next, id) => {
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id)) throw new AppError('Invalid instance id', 400);
  next();
});

// The page calls this on load to find out whether it is already logged in
router.get('/session', (req, res) => res.json({ success: true }));

router.get('/instances', adminController.list);
router.post('/instances', validate(createInstanceSchema), adminController.create);
router.patch('/instances/:id', validate(updateInstanceSchema), adminController.update);
router.delete('/instances/:id', adminController.remove);
router.get('/instances/:id/qr', adminController.qr);
router.post('/instances/:id/unlink', adminController.unlink);
router.post('/instances/:id/regenerate-key', adminController.regenerateKey);
router.get('/instances/:id/messages', adminController.messages);

export default router;