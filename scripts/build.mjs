import {cp, mkdtemp, mkdir, readFile, rename, rm, stat, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadBuildDependency, resolveBuildDependency} from './load-build-dependency.mjs';

const [{build: bundle}, {default: tailwindcss}, {default: dotenv}, {default: postcss}] =
  await Promise.all([
    loadBuildDependency('esbuild'),
    loadBuildDependency('@tailwindcss/postcss'),
    loadBuildDependency('dotenv'),
    loadBuildDependency('postcss'),
  ]);

const rootDir = fileURLToPath(new URL('../', import.meta.url));
const distDir = process.env.VEXRA_DIST_DIR
  ? path.resolve(rootDir, process.env.VEXRA_DIST_DIR)
  : path.join(rootDir, 'dist');

export async function buildFrontend({minify = process.env.NODE_ENV !== 'development'} = {}) {
  process.chdir(rootDir);
  const mode = process.env.NODE_ENV === 'development' ? 'development' : 'production';
  dotenv.config({
    path: [
      `.env.${mode}.local`,
      `.env.${mode}`,
      '.env.local',
      '.env',
    ].map((file) => path.join(rootDir, file)),
    quiet: true,
  });
  await mkdir(path.dirname(distDir), {recursive: true});
  const stageDir = await mkdtemp(path.join(path.dirname(distDir), '.vexra-dist-build-'));
  const backupDir = `${stageDir}-previous`;

  try {
    await mkdir(path.join(stageDir, 'assets'));

    const cssInput = path.join(rootDir, 'src/index.css');
    const cssOutput = path.join(stageDir, 'assets/app.css');
    let css = await readFile(cssInput, 'utf8');
    if (process.env.VEXRA_BUILD_TOOLS_DIR) {
      const tailwindImport = '@import "tailwindcss";';
      if (!css.includes(tailwindImport)) {
        throw new Error('Frontend CSS is missing its Tailwind CSS import.');
      }
      css = css.replace(
        tailwindImport,
        `@import "${resolveBuildDependency('tailwindcss/index.css')}";`,
      );
    }

    // esbuild extracts CSS imported by TS/TSX entry points into a separate
    // output file. Include that output in the main stylesheet instead of
    // silently discarding it (which left standalone pages unstyled).
    const bundleResult = await bundle({
      entryPoints: [{in: path.join(rootDir, 'src/main.tsx'), out: 'app'}],
      bundle: true,
      outdir: path.join(stageDir, 'assets'),
      entryNames: '[name]-[hash]',
      platform: 'browser',
      format: 'esm',
      target: 'es2022',
      jsx: 'automatic',
      minify,
      nodePaths: process.env.VEXRA_BUILD_TOOLS_DIR
        ? [path.join(path.resolve(process.env.VEXRA_BUILD_TOOLS_DIR), 'node_modules')]
        : undefined,
      define: {
        __VEXRA_API_URL__: JSON.stringify(process.env.VEXRA_API_URL || ''),
      },
      write: false,
    });
    const jsOutput = bundleResult.outputFiles.find((file) => file.path.endsWith('.js'));
    if (!jsOutput) throw new Error('esbuild did not produce the frontend JavaScript bundle.');
    const componentCssOutput = bundleResult.outputFiles.find((file) => file.path.endsWith('.css'));
    const componentCss = componentCssOutput ? componentCssOutput.text : '';
    const jsFilename = path.basename(jsOutput.path);
    await writeFile(path.join(stageDir, 'assets', jsFilename), jsOutput.contents);

    const tasks = await Promise.allSettled([
      postcss([tailwindcss({base: rootDir, optimize: minify})])
        .process(`${css}\n\n/* CSS imported by application components */\n${componentCss}`, {from: cssInput, to: cssOutput})
        .then(async (result) => {
          const hash = createHash('sha256').update(result.css).digest('hex').slice(0, 12);
          const filename = `app-${hash}.css`;
          await writeFile(path.join(stageDir, 'assets', filename), result.css);
          return filename;
        }),
      cp(path.join(rootDir, 'src/assets'), path.join(stageDir, 'src/assets'), {recursive: true}),
      cp(path.join(rootDir, 'public'), stageDir, {recursive: true}),
    ]);

    for (const task of tasks) {
      if (task.status === 'rejected') throw task.reason;
    }

    const cssFilename = tasks[0].value;
    const html = await readFile(path.join(rootDir, 'index.html'), 'utf8');
    const cssReference = 'href="/assets/app.css"';
    const jsReference = 'src="/assets/app.js"';
    if (!html.includes(cssReference) || !html.includes(jsReference)) {
      throw new Error('index.html is missing the frontend bundle references.');
    }
    const builtHtml = html
      .replace(cssReference, `href="/assets/${cssFilename}"`)
      .replace(jsReference, `src="/assets/${jsFilename}"`);
    await writeFile(path.join(stageDir, 'index.html'), builtHtml);

    for (const requiredOutput of ['index.html', `assets/${jsFilename}`, `assets/${cssFilename}`]) {
      const outputStat = await stat(path.join(stageDir, requiredOutput));
      if (!outputStat.isFile() || outputStat.size === 0) {
        throw new Error(`Build output is empty or not a file: ${requiredOutput}`);
      }
    }

    let hasPreviousBuild = false;
    try {
      await rename(distDir, backupDir);
      hasPreviousBuild = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    try {
      await rename(stageDir, distDir);
    } catch (error) {
      if (hasPreviousBuild) await rename(backupDir, distDir);
      throw error;
    }

    if (hasPreviousBuild) await rm(backupDir, {recursive: true, force: true});
  } finally {
    await rm(stageDir, {recursive: true, force: true});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildFrontend().catch((error) => {
    console.error('[vexra] Frontend build failed:', error);
    process.exitCode = 1;
  });
}
