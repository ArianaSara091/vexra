import {watch} from 'node:fs';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildFrontend} from './build.mjs';

const rootDir = fileURLToPath(new URL('../', import.meta.url));
process.chdir(rootDir);
process.env.NODE_ENV = 'development';

await buildFrontend({minify: false});

const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  cwd: rootDir,
  env: {...process.env, NODE_ENV: process.env.NODE_ENV || 'development'},
  stdio: 'inherit',
});

let buildTimer;
let buildRunning = false;
let buildPending = false;

function scheduleBuild() {
  clearTimeout(buildTimer);
  buildTimer = setTimeout(() => {
    if (buildRunning) {
      buildPending = true;
      return;
    }

    buildRunning = true;
    buildFrontend({minify: false})
      .catch((error) => console.error('[vexra] Development rebuild failed:', error))
      .finally(() => {
        buildRunning = false;
        if (buildPending) {
          buildPending = false;
          scheduleBuild();
        }
      });
  }, 100);
}

const sourceWatcher = watch(path.join(rootDir, 'src'), {recursive: true}, scheduleBuild);
const htmlWatcher = watch(path.join(rootDir, 'index.html'), scheduleBuild);

function closeWatchers() {
  clearTimeout(buildTimer);
  sourceWatcher.close();
  htmlWatcher.close();
}

server.once('error', (error) => {
  console.error('[vexra] Development server failed to start:', error);
  closeWatchers();
  process.exitCode = 1;
});

server.once('exit', (code) => {
  closeWatchers();
  process.exitCode = code ?? 1;
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.kill(signal));
}
