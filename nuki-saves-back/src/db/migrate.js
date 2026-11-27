import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import path from 'path';
import pool from './index.js';
import logger from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const sql = await readFile(
  path.join(__dirname, 'migrations', '001_create_download_logs.sql'),
  'utf-8'
);

await pool.query(sql);
logger.info('Migration completed');
await pool.end();
