import express from 'express';
import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { sendLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { instanceController } from '../controllers/instance.controller.js';
import { messageController } from '../controllers/message.controller.js';
import {
  sendTextSchema,
  sendMediaSchema,
  checkNumberSchema,
} from '../validators/message.validators.js';

const router = Router();

// Everything below requires a valid API key
router.use(auth);

// Status, QR and logout are not limited, so QR polling never hits the cap
router.get('/instance', instanceController.status);
router.get('/qr', instanceController.qr);
router.post('/logout', instanceController.logout);
router.delete('/instance', instanceController.destroy);

// The limiter sits only on routes that talk to WhatsApp
router.post('/send-text', sendLimiter, validate(sendTextSchema), messageController.sendText);
router.post(
  '/send-media',
  sendLimiter,
  express.json({ limit: '25mb' }),
  validate(sendMediaSchema),
  messageController.sendMedia
);
router.post('/check-number', sendLimiter, validate(checkNumberSchema), messageController.checkNumber);

export default router;