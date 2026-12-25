import { createBackendApp } from './app';
import { validateEnvironment } from './config';
import { db, initDatabase } from './db';
import { getSmtpStatus } from './mailer';
import { createHelpCenterRouter } from './help-center';

async function startBackend() {
  if ((process.env.JWT_SECRET || '').trim().length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters. Refusing to start with a random or weak session secret.');
  }
  const envCheck = validateEnvironment();
  if (!envCheck.valid) {
    console.warn(`[vexra-backend] Missing environment variables: ${envCheck.missing.join(', ')}`);
    if (process.env.STRICT_ENV_VALIDATION === 'true') {
      throw new Error(`Missing required environment variables: ${envCheck.missing.join(', ')}`);
    }
  }

  await initDatabase();

  const app = createBackendApp();
  app.use('/api/help', createHelpCenterRouter());
  const port = Number(process.env.PORT || 8080);

  const server = app.listen(port, '0.0.0.0', () => {
    const smtp = getSmtpStatus();
    console.log(`[vexra-backend] Listening on port ${port}`);
    console.log(
      `[vexra-backend] SMTP configured=${smtp.configured} host=${smtp.host} port=${smtp.port} secure=${smtp.secure} from=${smtp.from}${
        smtp.missingVars.length ? ` missing=${smtp.missingVars.join(',')}` : ''
      }`
    );
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startBackend().catch((err) => {
  console.error('[vexra-backend] Fatal startup error:', err);
  process.exit(1);
});
