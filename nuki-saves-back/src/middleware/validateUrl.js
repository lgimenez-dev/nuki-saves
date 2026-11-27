const ALLOWED_HOSTNAMES = new Set([
  'www.tiktok.com', 'tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com',
  'www.instagram.com', 'instagram.com',
  'twitter.com', 'x.com', 'www.twitter.com', 'www.x.com',
  'www.facebook.com', 'facebook.com', 'fb.watch',
  'www.youtube.com', 'youtube.com', 'youtu.be', 'm.youtube.com', 'music.youtube.com',
]);

export function validateUrl(req, res, next) {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  if (!ALLOWED_HOSTNAMES.has(parsed.hostname)) {
    return res.status(400).json({ error: 'Platform not supported' });
  }

  next();
}
