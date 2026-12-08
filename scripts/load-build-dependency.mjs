import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export async function loadBuildDependency(name) {
  const toolsDir = process.env.VEXRA_BUILD_TOOLS_DIR;
  if (!toolsDir) return import(name);

  const require = createRequire(path.join(path.resolve(toolsDir), 'package.json'));
  return import(pathToFileURL(require.resolve(name)).href);
}
