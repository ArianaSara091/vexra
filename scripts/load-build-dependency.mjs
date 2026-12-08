import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

function getRequire() {
  const toolsDir = process.env.VEXRA_BUILD_TOOLS_DIR;
  const packagePath = toolsDir
    ? path.join(path.resolve(toolsDir), 'package.json')
    : fileURLToPath(new URL('../package.json', import.meta.url));
  return createRequire(packagePath);
}

export function resolveBuildDependency(name) {
  return getRequire().resolve(name);
}

export async function loadBuildDependency(name) {
  return import(pathToFileURL(resolveBuildDependency(name)).href);
}
