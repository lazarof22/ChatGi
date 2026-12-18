import { Router } from 'express';
import express from 'express';
import { config } from '../config.js';
import { authenticate, requireUser } from '../middleware/auth.js';
import {
  initUpload, uploadChunk, getUploadStatus, cancelUpload, streamUpload, downloadFile,
} from '../controllers/fileController.js';

const router = Router();

router.post('/upload', authenticate, requireUser, streamUpload);
router.post('/init', authenticate, requireUser, initUpload);
router.put(
  '/:id/chunks/:index',
  authenticate,
  requireUser,
  express.raw({ type: () => true, limit: config.chunkSize + 1024 * 1024 }),
  uploadChunk
);
router.get('/:id/upload-status', authenticate, requireUser, getUploadStatus);
router.delete('/:id/upload', authenticate, requireUser, cancelUpload);
router.get('/:id', authenticate, downloadFile);

export default router;
