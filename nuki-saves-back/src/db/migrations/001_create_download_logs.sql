CREATE TABLE IF NOT EXISTS download_logs (
    id SERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    ip_address TEXT NOT NULL,
    user_agent TEXT,
    requested_url TEXT NOT NULL,
    platform TEXT NOT NULL,
    media_type TEXT,
    status TEXT NOT NULL,
    file_size INTEGER,
    processing_time INTEGER,
    job_id TEXT,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_timestamp ON download_logs (timestamp);
CREATE INDEX IF NOT EXISTS idx_ip ON download_logs (ip_address);
CREATE INDEX IF NOT EXISTS idx_platform ON download_logs (platform);
CREATE INDEX IF NOT EXISTS idx_status ON download_logs (status);
CREATE INDEX IF NOT EXISTS idx_job_id ON download_logs (job_id);
