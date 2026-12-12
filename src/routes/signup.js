import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { signupController } from '../controllers/signup.controller.js';
import { validate } from '../middleware/validate.js';
import { signupSchema } from '../validators/signup.validators.js';

const router = Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'Too many signup attempts, try again later' }),
});

router.get('/config', signupController.config);
router.post('/', signupLimiter, validate(signupSchema), signupController.create);

export default router;
