import express from 'express';
import { getMemoryFile } from '../config/cloudinary.js';

const router = express.Router();

/**
 * Serves uploaded Multer memoryStorage buffers when Cloudinary env vars are not configured.
 * Zero local disk writes (Vercel serverless safe).
 */
router.get('/preview/:fileId', (req, res) => {
  const file = getMemoryFile(req.params.fileId);
  if (!file) {
    return res.status(404).json({ message: 'Uploaded file preview not found or expired.' });
  }
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${file.originalName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.send(file.buffer);
});

export default router;
