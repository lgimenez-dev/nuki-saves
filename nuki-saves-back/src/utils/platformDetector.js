const PLATFORM_MAP = [
  { pattern: /tiktok\.com/, platform: 'tiktok' },
  { pattern: /instagram\.com/, platform: 'instagram' },
  { pattern: /(twitter|x)\.com/, platform: 'twitter' },
  { pattern: /facebook\.com|fb\.watch/, platform: 'facebook' },
  { pattern: /youtube\.com|youtu\.be/, platform: 'youtube' },
];

export function detectPlatform(url) {
  try {
    const { hostname } = new URL(url);
    for (const { pattern, platform } of PLATFORM_MAP) {
      if (pattern.test(hostname)) return platform;
    }
  } catch {
    // invalid URL
  }
  return 'unknown';
}
