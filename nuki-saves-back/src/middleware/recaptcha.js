import { config } from '../config/index.js';
import logger from '../utils/logger.js';

const VERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify';

export async function verifyRecaptcha(req, res, next) {
  if (!config.recaptcha.enabled) {
    return next();
  }

  const { captchaToken } = req.body;

  if (!captchaToken) {
    return res.status(400).json({ error: 'Captcha token is required' });
  }

  const params = new URLSearchParams({
    secret: config.recaptcha.secretKey,
    response: captchaToken,
    remoteip: req.ip,
  });

  let result;
  try {
    const response = await fetch(VERIFY_URL, { method: 'POST', body: params });
    result = await response.json();
  } catch (err) {
    logger.error('reCAPTCHA verification request failed', { error: err.message });
    return res.status(502).json({ error: 'Captcha verification unavailable' });
  }

  if (!result.success) {
    logger.warn('reCAPTCHA verification failed', { ip: req.ip, errors: result['error-codes'] });
    return res.status(400).json({ error: 'Captcha verification failed' });
  }

  next();
}
