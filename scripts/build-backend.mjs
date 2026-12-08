import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadBuildDependency} from './load-build-dependency.mjs';

const {build} = await loadBuildDependency('esbuild');

const rootDir = fileURLToPath(new URL('../', import.meta.url));
process.chdir(rootDir);
const outputDir = process.env.VEXRA_BACKEND_DIST_DIR
  ? path.resolve(rootDir, process.env.VEXRA_BACKEND_DIST_DIR)
  : path.join(rootDir, 'dist-backend');

await build({
  entryPoints: ['backend/server.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: path.join(outputDir, 'server.cjs'),
  nodePaths: process.env.VEXRA_BUILD_TOOLS_DIR
    ? [path.join(path.resolve(process.env.VEXRA_BUILD_TOOLS_DIR), 'node_modules')]
    : undefined,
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
