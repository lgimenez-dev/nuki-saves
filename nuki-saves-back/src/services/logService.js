import pool from '../db/index.js';

export async function createDownloadLog({ ip, userAgent, url, platform, status, jobId }) {
  const result = await pool.query(
    `INSERT INTO download_logs (ip_address, user_agent, requested_url, platform, status, job_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [ip, userAgent, url, platform, status, jobId]
  );
  return result.rows[0].id;
}

export async function updateDownloadLog(id, { status, fileSize, processingTime, errorMessage }) {
  await pool.query(
    `UPDATE download_logs
     SET status = $1, file_size = $2, processing_time = $3, error_message = $4
     WHERE id = $5`,
    [status, fileSize ?? null, processingTime ?? null, errorMessage ?? null, id]
  );
}
