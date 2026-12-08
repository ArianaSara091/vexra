import { createBackendApp } from './backend/app';
import { validateEnvironment } from './backend/config';
import { initDatabase } from './backend/db';

async function startServer() {
  const envCheck = validateEnvironment();
  if (!envCheck.valid) {
    console.warn(`[vexra.wtf] Missing environment variables: ${envCheck.missing.join(', ')}`);
    if (process.env.STRICT_ENV_VALIDATION === 'true') {
      throw new Error(`Missing required environment variables: ${envCheck.missing.join(', ')}`);
    }
  }

  await initDatabase();
  const app = createBackendApp();
  const port = Number(process.env.PORT || 3000);

  app.listen(port, '0.0.0.0', () => {
    console.log(`[vexra.wtf] Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[vexra.wtf] Fatal startup error:', err);
  process.exit(1);
});
