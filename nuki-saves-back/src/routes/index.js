import { Router } from 'express';
import healthController from '../controllers/healthController.js';
import downloadController from '../controllers/downloadController.js';
import { validateUrl } from '../middleware/validateUrl.js';
import { basicLimiter, advancedDownloadLimiter } from '../middleware/rateLimiter.js';
import { verifyRecaptcha } from '../middleware/recaptcha.js';

const router = Router();

router.get('/health', healthController.check);
router.post('/download', basicLimiter, validateUrl, verifyRecaptcha, advancedDownloadLimiter, downloadController.submit);
router.get('/status/:jobId', downloadController.status);
router.delete('/download/:jobId', downloadController.cancel);
router.get('/files/:filename', downloadController.serveFile);

export default router;
