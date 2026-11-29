import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

export const config = {
  port: Number(process.env.PORT || 3000),
  backendPort: Number(process.env.PORT || 8080),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: (process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  frontendUrl: (process.env.FRONTEND_URL || process.env.APP_URL || 'https://vexra.wtf').replace(/\/+$/, ''),
  dbPath: path.resolve(process.cwd(), process.env.DB_PATH || './data/vexra.db'),
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads'),
  jwtSecret: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : fallbackJwtSecret,
  smtp: {
    host: process.env.SMTP_HOST || 'mail.spacemail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: (process.env.SMTP_SECURE ?? 'true') !== 'false',
    user: process.env.SMTP_USER || 'noreply@vexra.wtf',
    pass: process.env.SMTP_PASS || '',
  },
  allowedOrigins: Array.from(
    new Set(
      [
        process.env.APP_URL,
        process.env.FRONTEND_URL,
        'https://vexra.wtf',
        'https://www.vexra.wtf',
        'http://localhost:3000',
        'http://localhost:5173',
        'http://127.0.0.1:3000',
      ]
        .filter((v): v is string => Boolean(v && v.trim()))
        .map((v) => v.replace(/\/+$/, ''))
    )
  ),
};
