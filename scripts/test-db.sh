#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="docker-compose.test.yml"
PROJECT_LABEL="operation-plan-be-test"

POSTGRES_HOST="localhost"
POSTGRES_PORT="5434"
POSTGRES_USER="test_user"
POSTGRES_DB="operation_plan_test"

MONGO_HOST="localhost"
MONGO_PORT="27019"

REDIS_HOST="localhost"
REDIS_PORT="6381"

# ─── Helpers ────────────────────────────────────────────────────────────────

log()  { echo "[test-db] $*"; }
err()  { echo "[test-db] ERROR: $*" >&2; }
die()  { err "$*"; exit 1; }

wait_for_postgres() {
  log "Waiting for Postgres on ${POSTGRES_HOST}:${POSTGRES_PORT}..."
  local retries=30
  until docker exec op_be_postgres_test pg_isready -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -q 2>/dev/null; do
    retries=$((retries - 1))
    [ $retries -le 0 ] && die "Postgres did not become ready in time"
    sleep 2
  done
  log "Postgres is ready."
}

wait_for_mongo() {
  log "Waiting for MongoDB on ${MONGO_HOST}:${MONGO_PORT}..."
  local retries=30
  until docker exec op_be_mongo_test mongosh --quiet --eval "db.adminCommand('ping')" > /dev/null 2>&1; do
    retries=$((retries - 1))
    [ $retries -le 0 ] && die "MongoDB did not become ready in time"
    sleep 2
  done
  log "MongoDB is ready."
}

wait_for_redis() {
  log "Waiting for Redis on ${REDIS_HOST}:${REDIS_PORT}..."
  local retries=30
  until docker exec op_be_redis_test redis-cli ping > /dev/null 2>&1; do
    retries=$((retries - 1))
    [ $retries -le 0 ] && die "Redis did not become ready in time"
    sleep 2
  done
  log "Redis is ready."
}

# ─── Commands ────────────────────────────────────────────────────────────────

cmd_start() {
  log "Starting test infrastructure..."
  docker compose -f "${COMPOSE_FILE}" up -d --wait
  log "All test services are up and healthy."
}

cmd_stop() {
  log "Stopping and removing test infrastructure..."
  docker compose -f "${COMPOSE_FILE}" down -v
  log "Done."
}

cmd_reset() {
  cmd_stop
  cmd_start
}

cmd_migrate() {
  log "Running database migrations (NODE_ENV=test)..."
  NODE_ENV=test npm run migrate:up
  log "Migrations complete."
}

cmd_status() {
  docker compose -f "${COMPOSE_FILE}" ps
}

cmd_logs() {
  docker compose -f "${COMPOSE_FILE}" logs --follow --tail=100
}

cmd_cleanup() {
  log "Running full cleanup..."
  docker compose -f "${COMPOSE_FILE}" down -v --remove-orphans || true
  docker system prune -f --filter "label=project=${PROJECT_LABEL}" || true
  log "Cleanup complete."
}

cmd_setup() {
  cmd_start
  cmd_migrate
  log "Test environment is ready."
}

# ─── Entry point ─────────────────────────────────────────────────────────────

COMMAND="${1:-help}"

case "${COMMAND}" in
  start)   cmd_start ;;
  stop)    cmd_stop ;;
  reset)   cmd_reset ;;
  migrate) cmd_migrate ;;
  status)  cmd_status ;;
  logs)    cmd_logs ;;
  cleanup) cmd_cleanup ;;
  setup)   cmd_setup ;;
  *)
    echo "Usage: $0 {start|stop|reset|migrate|status|logs|cleanup|setup}"
    exit 1
    ;;
esac
