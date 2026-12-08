import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

const rootDir = fileURLToPath(new URL('../', import.meta.url));
process.chdir(rootDir);

await build({
  entryPoints: ['backend/server.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist-backend/server.cjs',
  external: [
    'express',
    'cors',
    'express-rate-limit',
    'multer',
    'stripe',
    'sql.js',
    'nodemailer',
    'dotenv',
  ],
});
