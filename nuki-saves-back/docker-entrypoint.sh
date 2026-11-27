#!/bin/sh
set -e

# Migrations are idempotent (CREATE ... IF NOT EXISTS), safe to run on every start
node src/db/migrate.js
exec node src/index.js
