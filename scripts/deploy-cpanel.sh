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
  local path

  set +u
  source "$HOME/nodevenv/vexra-backend/22/bin/activate"
  set -u
  cd "$repo_dir"

  node -e 'const [major, minor] = process.versions.node.split(".").map(Number); if (major < 22 || (major === 22 && minor < 12)) { console.error("Vite 8 requires Node.js >=22.12.0"); process.exit(1); }'
  env -u NPM_CONFIG_PRODUCTION -u npm_config_production \
    -u NPM_CONFIG_OMIT -u npm_config_omit \
    NPM_CONFIG_BIN_LINKS=true npm_config_bin_links=true \
    NODE_ENV=development npm ci --include=dev --production=false --bin-links=true \
      --no-audit --no-fund --strict-allow-scripts
  if [[ ! -f node_modules/vite/bin/vite.js ]]; then
    printf 'Vite was missing after npm ci; installing frontend build dependencies explicitly.\n' >&2
    env -u NPM_CONFIG_PRODUCTION -u npm_config_production \
      -u NPM_CONFIG_OMIT -u npm_config_omit \
      NPM_CONFIG_BIN_LINKS=true npm_config_bin_links=true \
      NODE_ENV=development npm install --include=dev --production=false --bin-links=true \
        --no-save --package-lock=false --no-audit --no-fund \
        --strict-allow-scripts vite @vitejs/plugin-react
  fi
  if [[ ! -f node_modules/vite/bin/vite.js ]]; then
    printf 'Vite is still unavailable after installing frontend build dependencies.\n' >&2
    return 1
  fi
  node node_modules/vite/bin/vite.js build
  node_modules/esbuild/bin/esbuild backend/server.ts --bundle --platform=node --format=cjs \
    --outfile=dist-backend/server.cjs --external:express --external:cors \
    --external:express-rate-limit --external:multer --external:stripe --external:sql.js \
    --external:nodemailer --external:dotenv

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
  for path in "$deploy_dir/package.json" "$deploy_dir/package-lock.json" "$deploy_dir/node_modules"; do
    if [[ -L "$path" ]]; then
      printf 'Refusing symlink deployment path: %s\n' "$path" >&2
      return 1
    fi
  done
  mkdir -p -- "$deploy_dir/tmp"

  cp -f -- vexra-backend/package.json "$deploy_dir/package.json"
  cp -f -- vexra-backend/package-lock.json "$deploy_dir/package-lock.json"
  (
    cd "$deploy_dir"
    npm install --omit=dev --no-audit --no-fund --strict-allow-scripts
  )

  sync_build_assets "$repo_dir" "$deploy_dir"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
