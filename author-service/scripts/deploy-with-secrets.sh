#!/usr/bin/env bash
set +x
set -euo pipefail

if [[ ! -t 0 || ! -f wrangler.jsonc ]]; then
  printf '%s\n' '请先生成 wrangler.jsonc，再在交互式终端运行 npm run deploy:secrets。' >&2
  exit 1
fi

read -r -s -p 'GitHub OAuth Client Secret: ' author_deploy_client_secret
printf '\n'
read -r -s -p 'GitHub Fine-grained PAT: ' author_deploy_publish_token
printf '\n'
if [[ -z "$author_deploy_client_secret" || -z "$author_deploy_publish_token" ]]; then
  printf '%s\n' '两项 GitHub 凭据都需要输入。' >&2
  exit 1
fi

umask 077
secrets_file=$(mktemp "${TMPDIR:-/tmp}/evan-author-secrets.XXXXXXXX")
trap 'rm -f "$secrets_file"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
AUTHOR_DEPLOY_CLIENT_SECRET="$author_deploy_client_secret" \
AUTHOR_DEPLOY_PUBLISH_TOKEN="$author_deploy_publish_token" \
  node -e 'console.log(JSON.stringify({
    GITHUB_CLIENT_SECRET: process.env.AUTHOR_DEPLOY_CLIENT_SECRET,
    PUBLISH_TOKEN: process.env.AUTHOR_DEPLOY_PUBLISH_TOKEN,
  }))' > "$secrets_file"
unset author_deploy_client_secret author_deploy_publish_token
wrangler deploy --config wrangler.jsonc --secrets-file "$secrets_file"
