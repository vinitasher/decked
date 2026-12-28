#!/usr/bin/env bash
# In GitHub Actions: lets git read the private Tern repository, and only that one.
set -Eeuo pipefail

if [[ -z "${TERN_REPO_TOKEN:-}" ]]; then
  echo "::error::Add the repository secret TERN_REPO_TOKEN, with read access to vinitasher/tern."
  exit 1
fi
git config --global url."https://x-access-token:${TERN_REPO_TOKEN}@github.com/vinitasher/tern".insteadOf \
  "https://github.com/vinitasher/tern"
