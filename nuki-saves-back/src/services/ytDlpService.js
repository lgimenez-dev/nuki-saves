import { spawn } from 'child_process';
import { promises as fs, createWriteStream } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import archiver from 'archiver';
import { config } from '../config/index.js';
import logger from '../utils/logger.js';

const activeProcesses = new Map();

export async function cancelDownload(jobId) {
  const entry = activeProcesses.get(jobId);
  if (!entry) return;

  const { proc, uuid, playlist } = entry;
  proc.kill('SIGTERM');
  activeProcesses.delete(jobId);

  try {
    if (playlist) {
      await fs.rm(path.join(config.tempDir, uuid), { recursive: true, force: true });
      await fs.rm(path.join(config.tempDir, `${uuid}.zip`), { force: true });
    } else {
      const entries = await fs.readdir(config.tempDir);
      await Promise.all(
        entries
          .filter((e) => e.startsWith(uuid))
          .map((e) => fs.rm(path.join(config.tempDir, e), { force: true }))
      );
    }
  } catch (err) {
    logger.warn('Failed to clean up cancelled download files', { jobId, error: err.message });
  }
}

const ALLOWED_AUDIO_FORMATS = new Set(['mp3', 'aac', 'flac', 'opus', 'wav']);
const ALLOWED_VIDEO_FORMATS = new Set(['mp4', 'webm', 'mkv']);
const ALLOWED_RESOLUTIONS = new Set(['2160', '1080', '720', '480', '360']);
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.webp', '.png']);

function buildArgs(url, options = {}) {
  const uuid = uuidv4();
  const outputPath = path.join(config.tempDir, `${uuid}.%(ext)s`);

  const args = [
    '--no-playlist',
    '--quiet',
    '--js-runtimes', 'node',
    '--output', outputPath,
  ];

  if (options.audioOnly) {
    const audioFormat = ALLOWED_AUDIO_FORMATS.has(options.audioFormat) ? options.audioFormat : 'mp3';
    args.push('--extract-audio', '--audio-format', audioFormat);

    const audioQuality = Number.isInteger(options.audioQuality) && options.audioQuality >= 0 && options.audioQuality <= 9
      ? options.audioQuality
      : null;
    if (audioQuality !== null) args.push('--audio-quality', String(audioQuality));
  }

  if (options.format) {
    args.push('--format', options.format);
  } else if (options.resolution && ALLOWED_RESOLUTIONS.has(String(options.resolution))) {
    args.push('--format', `bestvideo[height<=${options.resolution}]+bestaudio/best[height<=${options.resolution}]`);
  }

  if (!options.audioOnly && options.videoFormat && ALLOWED_VIDEO_FORMATS.has(options.videoFormat)) {
    args.push('--merge-output-format', options.videoFormat);
  }

  if (options.noWatermark) args.push('--no-watermark');
  if (options.writeThumbnail) args.push('--write-thumbnail', '--convert-thumbnails', 'jpg');
  if (config.ytDlpCookiesPath) args.push('--cookies', config.ytDlpCookiesPath);

  args.push(url);
  return { args, uuid };
}

function zipDirectory(sourceDir, zipPath) {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 0 } });
    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize();
  });
}

export function downloadMedia(url, options = {}, jobId = null) {
  return new Promise((resolve, reject) => {
    const { args, uuid } = buildArgs(url, options);

    logger.debug('Spawning yt-dlp', { binary: config.ytDlpPath, args });

    const proc = spawn(config.ytDlpPath, args, { shell: false });
    if (jobId) activeProcesses.set(jobId, { proc, uuid, playlist: false });

    let stderr = '';

    proc.stderr.on('data', (data) => { stderr += data.toString(); });

    proc.on('close', async (code) => {
      if (jobId) activeProcesses.delete(jobId);
      if (code !== 0) {
        logger.error('yt-dlp failed', { code, stderr });
        return reject(new Error(stderr || `yt-dlp exited with code ${code}`));
      }

      try {
        const entries = await fs.readdir(config.tempDir);
        const matches = entries.filter((e) => e.startsWith(uuid));

        const mediaEntry =
          matches.find((e) => !IMAGE_EXTS.has(path.extname(e).toLowerCase())) ??
          matches.find((e) => IMAGE_EXTS.has(path.extname(e).toLowerCase()));

        if (!mediaEntry) {
          return reject(new Error('yt-dlp exited 0 but output file not found'));
        }

        const filePath = path.join(config.tempDir, mediaEntry);
        const isImageMedia = IMAGE_EXTS.has(path.extname(mediaEntry).toLowerCase());
        const thumbnailEntry = isImageMedia
          ? undefined
          : matches.find((e) => IMAGE_EXTS.has(path.extname(e).toLowerCase()));
        const thumbnailPath = thumbnailEntry ? path.join(config.tempDir, thumbnailEntry) : undefined;

        logger.info('yt-dlp completed', { filePath, thumbnailPath });
        resolve({ filePath, thumbnailPath });
      } catch (err) {
        reject(err);
      }
    });

    proc.on('error', (err) => {
      if (jobId) activeProcesses.delete(jobId);
      logger.error('Failed to spawn yt-dlp', { error: err.message });
      reject(new Error(`yt-dlp not found. Make sure yt-dlp is installed and in your PATH.`));
    });
  });
}

export function downloadPlaylist(url, options = {}, jobId = null) {
  return new Promise((resolve, reject) => {
    const uuid = uuidv4();
    const playlistDir = path.join(config.tempDir, uuid);
    const zipPath = path.join(config.tempDir, `${uuid}.zip`);
    const outputTemplate = path.join(playlistDir, '%(playlist_index)s - %(title)s.%(ext)s');

    const args = [
      '--quiet',
      '--js-runtimes', 'node',
      '--embed-metadata',
      '--embed-thumbnail',
      '--output', outputTemplate,
    ];

    if (options.audioOnly) {
      const audioFormat = ALLOWED_AUDIO_FORMATS.has(options.audioFormat) ? options.audioFormat : 'mp3';
      args.push('--extract-audio', '--audio-format', audioFormat);
      const audioQuality = Number.isInteger(options.audioQuality) && options.audioQuality >= 0 && options.audioQuality <= 9
        ? options.audioQuality
        : null;
      if (audioQuality !== null) args.push('--audio-quality', String(audioQuality));
    }

    if (options.format) {
      args.push('--format', options.format);
    } else if (options.resolution && ALLOWED_RESOLUTIONS.has(String(options.resolution))) {
      args.push('--format', `bestvideo[height<=${options.resolution}]+bestaudio/best[height<=${options.resolution}]`);
    }

    if (!options.audioOnly && options.videoFormat && ALLOWED_VIDEO_FORMATS.has(options.videoFormat)) {
      args.push('--merge-output-format', options.videoFormat);
    }

    if (options.noWatermark) args.push('--no-watermark');
    if (config.ytDlpCookiesPath) args.push('--cookies', config.ytDlpCookiesPath);

    args.push(url);

    logger.debug('Spawning yt-dlp (playlist)', { binary: config.ytDlpPath, args });

    const proc = spawn(config.ytDlpPath, args, { shell: false });
    if (jobId) activeProcesses.set(jobId, { proc, uuid, playlist: true });

    let stderr = '';
    proc.stderr.on('data', (data) => { stderr += data.toString(); });

    proc.on('close', async (code) => {
      if (jobId) activeProcesses.delete(jobId);
      if (code !== 0) {
        logger.error('yt-dlp playlist failed', { code, stderr });
        return reject(new Error(stderr || `yt-dlp exited with code ${code}`));
      }

      try {
        await zipDirectory(playlistDir, zipPath);
        await fs.rm(playlistDir, { recursive: true });
        logger.info('yt-dlp playlist completed', { zipPath });
        resolve({ filePath: zipPath });
      } catch (err) {
        reject(err);
      }
    });

    proc.on('error', (err) => {
      if (jobId) activeProcesses.delete(jobId);
      logger.error('Failed to spawn yt-dlp', { error: err.message });
      reject(new Error('yt-dlp not found. Make sure yt-dlp is installed and in your PATH.'));
    });
  });
}

export async function getMediaInfo(url) {
  return new Promise((resolve, reject) => {
    const args = ['--dump-json', '--no-playlist', '--quiet'];
    if (config.ytDlpCookiesPath) args.push('--cookies', config.ytDlpCookiesPath);
    args.push(url);
    const proc = spawn(config.ytDlpPath, args, { shell: false });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });

    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(stderr || `yt-dlp exited with code ${code}`));
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error('Failed to parse yt-dlp JSON output'));
      }
    });

    proc.on('error', (err) => reject(new Error(`yt-dlp not found: ${err.message}`)));
  });
}
