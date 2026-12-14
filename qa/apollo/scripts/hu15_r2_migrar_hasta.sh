#!/bin/sh
# QA HU-15 (APO-73) R2 · aplica con psql las migraciones de Prisma de la posición $2 a la $3 (1-based, orden de carpeta) en la base $1.
# Uso: sh qa/apollo/scripts/hu15_r2_migrar_hasta.sh <base> <desde> <hasta>
set -e
DIR=apps/api/prisma/migrations
ls "$DIR" | grep -v migration_lock | sed -n "$2,$3p" | while read m; do
  echo "== $m"
  docker exec -i apollo-qa-db psql -U apollo -d "$1" -q -v ON_ERROR_STOP=1 < "$DIR/$m/migration.sql"
done
