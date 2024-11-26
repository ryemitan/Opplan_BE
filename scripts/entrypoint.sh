#!/bin/sh
set -e

# Run Sequelize migrations
node /app/dist/common/database/migrate-up.js > /var/log/migrstions-output.txt

exec "$@"
