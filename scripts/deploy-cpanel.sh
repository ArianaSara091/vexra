#!/usr/bin/env bash
set -euo pipefail

restore_build_assets() {
  local deploy_dir="$1"
  local stage_dir="$2"
  shift 2

  local -a assets=("$@")
  local i asset target backup

  for ((i = ${#assets[@]} - 1; i >= 0; i--)); do
    asset="${assets[i]}"
    case "$asset" in
      dist|dist-backend) ;;
      *) return 2 ;;
    esac

    target="$deploy_dir/$asset"
    backup="$stage_dir/previous-$asset"

    if [[ -L "$target" ]]; then
      return 1
    fi
    if ! rm -rf -- "$target"; then
      return 1
    fi
    if [[ -d "$backup" ]] && ! mv -- "$backup" "$target"; then
      return 1
    fi
  done
}

sync_build_assets() {
  local source_dir="$1"
  local deploy_dir="$2"
  local stage_dir asset target backup
  local -a swapped=()

  if [[ "$deploy_dir" != /* || "$deploy_dir" == "/" ]]; then
    printf 'Refusing unsafe deployment path: %s\n' "$deploy_dir" >&2
    return 1
  fi
  if [[ -L "$deploy_dir" ]]; then
    printf 'Refusing symlink deployment path: %s\n' "$deploy_dir" >&2
    return 1
  fi
  if [[ -L "$deploy_dir/tmp" ]]; then
    printf 'Refusing symlink staging path: %s\n' "$deploy_dir/tmp" >&2
    return 1
  fi

  for asset in dist dist-backend; do
    if [[ -L "$source_dir/$asset" || ! -d "$source_dir/$asset" ]]; then
      printf 'Missing or unsafe build output: %s\n' "$source_dir/$asset" >&2
      return 1
    fi
    if [[ -L "$deploy_dir/$asset" ]]; then
      printf 'Refusing symlink build target: %s\n' "$deploy_dir/$asset" >&2
      return 1
    fi
    if [[ -e "$deploy_dir/$asset" && ! -d "$deploy_dir/$asset" ]]; then
      printf 'Build target is not a directory: %s\n' "$deploy_dir/$asset" >&2
      return 1
    fi
  done

  mkdir -p -- "$deploy_dir/tmp"
  stage_dir="$(mktemp -d "$deploy_dir/tmp/vexra-deploy.XXXXXX")"
  for asset in dist dist-backend; do
    if ! mkdir -- "$stage_dir/$asset" || ! cp -R -- "$source_dir/$asset/." "$stage_dir/$asset/"; then
      rm -rf -- "$stage_dir"
      return 1
    fi
  done

  if [[ ! -s "$stage_dir/dist/index.html" || ! -s "$stage_dir/dist-backend/server.cjs" ]]; then
    printf 'Build outputs are incomplete; leaving existing assets untouched.\n' >&2
    rm -rf -- "$stage_dir"
    return 1
  fi

  for asset in dist dist-backend; do
    target="$deploy_dir/$asset"
    backup="$stage_dir/previous-$asset"

    if [[ -e "$target" ]] && ! mv -- "$target" "$backup"; then
      printf 'Could not stage existing build target: %s\n' "$target" >&2
      if ! restore_build_assets "$deploy_dir" "$stage_dir" "${swapped[@]}"; then
        printf 'Could not roll back build assets; recovery files remain in %s\n' "$stage_dir" >&2
      fi
      return 1
    fi
    if ! mv -- "$stage_dir/$asset" "$target"; then
      if [[ -d "$backup" ]] && ! mv -- "$backup" "$target"; then
        printf 'Could not restore existing build target: %s\n' "$target" >&2
      fi
      if ! restore_build_assets "$deploy_dir" "$stage_dir" "${swapped[@]}"; then
        printf 'Could not roll back build assets; recovery files remain in %s\n' "$stage_dir" >&2
      fi
      return 1
    fi
    swapped+=("$asset")
  done

  if ! touch "$deploy_dir/tmp/restart.txt"; then
    if ! restore_build_assets "$deploy_dir" "$stage_dir" "${swapped[@]}"; then
      printf 'Could not roll back build assets; recovery files remain in %s\n' "$stage_dir" >&2
    fi
    return 1
  fi

  rm -rf -- "$stage_dir"
}

main() {
  local repo_dir="$HOME/repositories/vexra"
  local deploy_dir="$HOME/vexra-backend"
  local nodevenv_dir="$HOME/nodevenv/vexra-backend/22"
  local nodevenv_real node_modules_target
  local build_dir build_tools_dir
  local path

  set +u
  source "$HOME/nodevenv/vexra-backend/22/bin/activate"
  set -u
  cd "$repo_dir"

  node -e 'const major = Number(process.versions.node.split(".")[0]); if (major < 22) { console.error("The frontend build requires Node.js >=22"); process.exit(1); }'
  env -u NPM_CONFIG_PRODUCTION -u npm_config_production \
    -u NPM_CONFIG_OMIT -u npm_config_omit \
    NODE_ENV=development npm ci --include=dev --production=false \
      --no-audit --no-fund --strict-allow-scripts

  if [[ ! -f vexra-backend/package.json || ! -f vexra-backend/package-lock.json ]]; then
    printf 'Backend package manifest or lockfile is missing.\n' >&2
    return 1
  fi

  if [[ -L "$deploy_dir" ]]; then
    printf 'Refusing symlink deployment path: %s\n' "$deploy_dir" >&2
    return 1
  fi
  if [[ -L "$deploy_dir/tmp" ]]; then
    printf 'Refusing symlink staging path: %s\n' "$deploy_dir/tmp" >&2
    return 1
  fi
  for path in "$deploy_dir/package.json" "$deploy_dir/package-lock.json"; do
    if [[ -L "$path" ]]; then
      printf 'Refusing symlink deployment path: %s\n' "$path" >&2
      return 1
    fi
  done
  mkdir -p -- "$deploy_dir/tmp"

  cp -f -- vexra-backend/package.json "$deploy_dir/package.json"
  cp -f -- vexra-backend/package-lock.json "$deploy_dir/package-lock.json"

  if [[ -L "$deploy_dir/node_modules" ]]; then
    if [[ ! -d "$deploy_dir/node_modules" ]]; then
      printf 'cPanel node_modules symlink is broken or does not point to a directory: %s\n' "$deploy_dir/node_modules" >&2
      return 1
    fi
    nodevenv_real="$(realpath -e -- "$nodevenv_dir")" || {
      printf 'Could not resolve cPanel Node.js virtual environment: %s\n' "$nodevenv_dir" >&2
      return 1
    }
    node_modules_target="$(realpath -e -- "$deploy_dir/node_modules")" || {
      printf 'Could not resolve cPanel-managed node_modules: %s\n' "$deploy_dir/node_modules" >&2
      return 1
    }
    case "$node_modules_target/" in
      "$nodevenv_real/"*) ;;
      *)
        printf 'Refusing node_modules symlink outside the cPanel Node.js virtual environment: %s\n' "$node_modules_target" >&2
        return 1
        ;;
    esac
    if ! (
      cd "$deploy_dir"
      node -e 'for (const name of Object.keys(require("./package.json").dependencies || {})) { try { require.resolve(name); } catch { console.error(`Missing backend dependency in cPanel-managed node_modules: ${name}`); process.exitCode = 1; } }'
    ); then
      printf 'Install backend dependencies through the cPanel Node.js virtual environment, then retry deployment.\n' >&2
      return 1
    fi
    printf 'Using cPanel-managed node_modules symlink without modifying its target.\n'
  elif [[ -e "$deploy_dir/node_modules" && ! -d "$deploy_dir/node_modules" ]]; then
    printf 'Deployment node_modules path is not a directory: %s\n' "$deploy_dir/node_modules" >&2
    return 1
  else
    (
      cd "$deploy_dir"
      npm install --omit=dev --no-audit --no-fund --strict-allow-scripts
    )
  fi
  build_dir="$(mktemp -d "$deploy_dir/tmp/vexra-build.XXXXXX")"
  build_tools_dir="$build_dir/build-tools"
  if ! node - "$repo_dir" "$build_tools_dir" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [repoDir, buildToolsDir] = process.argv.slice(2);
const packageJson = require(path.join(repoDir, 'package.json'));
const lock = require(path.join(repoDir, 'package-lock.json'));
const names = ['esbuild', '@tailwindcss/postcss', 'postcss', 'dotenv'];
const dependencies = Object.fromEntries(names.map((name) => {
  const locked = lock.packages[`node_modules/${name}`]?.version;
  if (!locked) throw new Error(`Missing locked build dependency: ${name}`);
  return [name, locked];
}));
const allowScripts = Object.fromEntries(
  Object.entries(packageJson.allowScripts || {})
    .filter(([name]) => name === `esbuild@${dependencies.esbuild}`)
);
fs.mkdirSync(buildToolsDir, {recursive: true});
fs.writeFileSync(
  path.join(buildToolsDir, 'package.json'),
  JSON.stringify({name: 'vexra-cpanel-build-tools', private: true, dependencies, allowScripts})
);
NODE
  then
    rm -rf -- "$build_dir"
    return 1
  fi
  if ! env -u NPM_CONFIG_PRODUCTION -u npm_config_production \
    -u NPM_CONFIG_OMIT -u npm_config_omit \
    NODE_ENV=production npm install --prefix "$build_tools_dir" --no-save \
      --package-lock=false --no-audit --no-fund --strict-allow-scripts; then
    rm -rf -- "$build_dir"
    return 1
  fi
  if ! VEXRA_BUILD_TOOLS_DIR="$build_tools_dir" \
    VEXRA_DIST_DIR="$build_dir/dist" npm run build; then
    rm -rf -- "$build_dir"
    return 1
  fi
  if ! VEXRA_BUILD_TOOLS_DIR="$build_tools_dir" \
    VEXRA_BACKEND_DIST_DIR="$build_dir/dist-backend" npm run build:backend; then
    rm -rf -- "$build_dir"
    return 1
  fi
  if ! sync_build_assets "$build_dir" "$deploy_dir"; then
    rm -rf -- "$build_dir"
    return 1
  fi

  rm -rf -- "$build_dir"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
