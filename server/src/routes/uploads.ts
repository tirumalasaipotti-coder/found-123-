import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env, isFirebaseConfigured } from '../config/env.js';
import { getStorageAdmin } from '../config/firebase.js';
import { AuthenticatedRequest, requireSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';

const router = Router();

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const previewImages = new Map<string, { buffer: Buffer; mimeType: string }>();

const uploadSchema = z.object({
  imageBase64: z.string().min(20).max(7_000_000),
  mimeType: z.string().refine((m) => ALLOWED_MIME_TYPES.has(m), {
    message: 'Invalid image type. Only JPEG, PNG, and WebP are allowed.',
  }),
});

router.get('/preview/:id', (req, res) => {
  const entry = previewImages.get(String(req.params.id));
  if (!entry) {
    res.status(404).json({ error: 'Preview image not found.' });
    return;
  }
  res.setHeader('Content-Type', entry.mimeType);
  res.send(entry.buffer);
});

router.post('/', requireSession, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { imageBase64, mimeType } = uploadSchema.parse(req.body);
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.byteLength > 5 * 1024 * 1024) {
      throw new HttpError(400, 'Image exceeds maximum size of 5 MB.');
    }

    if (!isFirebaseConfigured() || !env.firebaseStorageBucket) {
      const id = crypto.randomUUID();
      previewImages.set(id, { buffer, mimeType });
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      res.status(201).json({
        imageUrl: `${baseUrl}/api/uploads/preview/${id}`,
        previewMode: true,
      });
      return;
    }

    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const filePath = `items/${req.user!.uid}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const bucket = getStorageAdmin().bucket(env.firebaseStorageBucket);
    const file = bucket.file(filePath);

    const downloadToken = crypto.randomUUID();
    await file.save(buffer, {
      metadata: {
        contentType: mimeType,
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
        },
      },
    });

    const encodedPath = encodeURIComponent(filePath);
    const imageUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;
    res.status(201).json({ imageUrl });
  } catch (err) {
    next(err);
  }
});

export default router;
