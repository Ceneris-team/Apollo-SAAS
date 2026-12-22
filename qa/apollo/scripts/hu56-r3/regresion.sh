# QA HU-56 R3 · regresión base en paralelo (API, web, aislamiento, lint, paquetes, infra). Uso: regresion.sh <repo> <evidencias> <estado> <shims>
R=$1 EV=$2 S=$3; export PATH="$4:$PATH"; rm -f $S; cd $R/apps/api
t(){ n=$1; shift; s=$SECONDS; "$@" > $EV/$n.log 2>&1; echo "$n exit $? $((SECONDS-s))s" >> $S; }
P='docker exec apollo-qa-db psql -U apollo -At'; K=$(node -p "require('crypto').randomBytes(12).toString('hex')")
B="$(grep ^DATABASE_URL .env | cut -d= -f2- | tr -d "\"'\r")"; A="$(echo "$B" | sed -E 's#/apollo(\?|$)#/apollo_hu56_r3_rls\1#')"
case "$A" in *apollo_hu56_r3_rls*) ;; *) echo "URL inesperada" >> $S; exit 1;; esac
rls(){ $P -d postgres -c "CREATE DATABASE apollo_hu56_r3_rls" -c "CREATE ROLE qa_rls_hu56_r3 LOGIN PASSWORD '$K' NOBYPASSRLS" >/dev/null
 DATABASE_URL="$A" node_modules/.bin/prisma migrate deploy 2>&1 | tail -2
 $P -d apollo_hu56_r3_rls -c "GRANT USAGE ON SCHEMA public TO qa_rls_hu56_r3" -c "GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO qa_rls_hu56_r3" -c "GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO qa_rls_hu56_r3" >/dev/null
 U="postgresql://qa_rls_hu56_r3:$K@127.0.0.1:5434/apollo_hu56_r3_rls?schema=public"
 RLS_TEST_DATABASE_URL="$U" DATABASE_URL="$U" node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --testRegex=rls.integration.test.ts --json --outputFile=$EV/regresion-rls-jest.json; r=$?
 $P -d postgres -c "DROP DATABASE apollo_hu56_r3_rls WITH (FORCE)" -c "DROP ROLE qa_rls_hu56_r3" >/dev/null; return $r; }
t regresion-rls rls &
t regresion-api node node_modules/jest/bin/jest.js --maxWorkers=4 --json --outputFile=$EV/regresion-api-jest.json &
( cd ../client; t regresion-client node node_modules/vitest/vitest.mjs run src --testTimeout=20000 --maxWorkers=3; t regresion-client-scripts node --test scripts/*.test.cjs ) &
( t regresion-scripts node --test scripts/inspeccionar-material.test.cjs scripts/inspeccion-por-partes.test.cjs scripts/renderizar-diapositivas.test.mjs scripts/checksums-migraciones.test.cjs
  cd $R; t regresion-paquetes pnpm turbo run test --filter='...[a84b0c1]' --filter='!api' --filter='!client' --filter='!@apollo/infra' --concurrency=2
  t regresion-lint pnpm turbo run lint --filter='...[a84b0c1]' --concurrency=2 ) &
wait; echo FIN >> $S
