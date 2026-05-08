#!/bin/sh
set -e

echo "==> Running migrations..."
if ! node /app/dist/common/database/migrate-up.js; then
  echo "==> FATAL: migrations failed"
  exit 1
fi

echo "==> Running DCR scripts..."
if ! node /app/dist/common/dcr/run-dcrs.js; then
  echo "==> FATAL: DCR runner failed (see stderr above)"
  exit 1
fi

echo "==> Starting app: $@"
exec "$@"
