#!/bin/sh
set -e

# Run Sequelize migrations
node /app/dist/common/database/migrate-up.js

exec "$@"
