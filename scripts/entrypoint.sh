#!/bin/sh
set -e

# Run Sequelize migrations
node /app/dist/common/database/migrate-up.js > /var/log/migrstions-output.txt

# Run DCR scripts
echo "Executing DCR scripts..."
node /app/dist/common/dcr/run-dcrs.js

echo "Executing command: $@"
exec "$@"
