import crypto from 'node:crypto';
import { Router } from 'express';
import { createSessionToken, verifySessionToken } from '../middleware/auth.js';

const router = Router();

router.post('/', (req, res) => {
  const existingHeader = req.headers['x-session-token'];
  const existingToken =
    typeof existingHeader === 'string' ? existingHeader.trim() : '';

  if (existingToken) {
    const existingUid = verifySessionToken(existingToken);
    if (existingUid) {
      res.json({ uid: existingUid, token: existingToken });
      return;
    }
  }

  const uid = `user-${crypto.randomUUID()}`;
  const token = createSessionToken(uid);
  res.status(201).json({ uid, token });
});

export default router;
