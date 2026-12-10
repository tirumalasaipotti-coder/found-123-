import { Router } from 'express';
import { z } from 'zod';
import { requireSession } from '../middleware/auth.js';
import { aiLimiter } from '../middleware/rateLimiter.js';
import { identifyObjectFromImage } from '../services/geminiService.js';

const router = Router();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
]);

const identifySchema = z.object({
  imageBase64: z.string().min(20).max(7_000_000),
  mimeType: z.string().refine((m) => ALLOWED_MIME_TYPES.has(m), {
    message: 'Unsupported image MIME type. Use JPEG, PNG, or WebP.',
  }),
});

router.post('/identify', requireSession, aiLimiter, async (req, res, next) => {
  try {
    const { imageBase64, mimeType } = identifySchema.parse(req.body);
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const result = await identifyObjectFromImage(cleanBase64, mimeType);
    res.json({ identification: result });
  } catch (err) {
    next(err);
  }
});

export default router;
