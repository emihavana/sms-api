import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { accountController } from '../controllers/account.controller.js';
import { userSession } from '../middleware/userSession.js';
import { validate } from '../middleware/validate.js';
import {
  loginSchema,
  createInstanceSchema,
  claimInstanceSchema,
} from '../validators/account.validators.js';

const router = Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Too many attempts, try again later' }),
});

router.post('/login', loginLimiter, validate(loginSchema), accountController.login);
router.post('/logout', accountController.logout);
router.use(userSession);
router.get('/session', accountController.session);
router.post('/instance', validate(createInstanceSchema), accountController.createInstance);
router.post('/claim-instance', validate(claimInstanceSchema), accountController.claimInstance);

export default router;
