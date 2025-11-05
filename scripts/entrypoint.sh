#!/bin/sh
set -e

# Run Sequelize migrations
node /app/dist/common/database/migrate-up.js > /var/log/migrstions-output.txt

# Run DCR scripts
node /app/dist/scripts/dcr/run-dcrs.js > /var/log/dcrs-output.txt

exec "$@"
