# Features

What each feature listed in the [root README](../README.md#features) does.

## Single download

- Resolution: best, 4K, 1080p, 720p, 480p or 360p.
- Container: MP4, WebM or MKV.
- Audio only: MP3, AAC, FLAC, Opus or WAV, with a quality setting.

## Playlist mode

Downloads every entry, embeds metadata and cover art, and packs everything into a single ZIP.

## Asynchronous jobs

- The API returns a `jobId` right away and the work happens in a queue.
- The UI polls, can cancel a running job, and picks up the job again after a page refresh.

## Preview

Shows a thumbnail and a video/audio player before downloading.

## Temporary storage

Files are deleted automatically after `MAX_FILE_AGE_MINS`.

## Abuse protection

- Per-IP rate limiting, daily download cap and cooldown.
- Domain allowlist.
- Google reCAPTCHA v2.

## Logging

Every request is stored in PostgreSQL (platform, status, size, processing time, error).

## Queue dashboard

Bull Board at `/admin/queues`, on by default in development and opt-in in production (`BULL_BOARD_ENABLED`).
