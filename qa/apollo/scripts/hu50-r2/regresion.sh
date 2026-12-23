# QA HU-50 R2 · regresión en paralelo: Jest api por impacto, RLS (base y rol propios), ESLint, tsc cliente, vitest de las pantallas.
R=$(cd "$(dirname "$0")/../../../.." && pwd); EV=$R/qa/apollo/03_Evidencias/HU50/R2-315c739; S=$EV/../estado-r2.txt; rm -f "$S"; cd $R/apps/api
t(){ n=$1; shift; s=$SECONDS; "$@" > $EV/$n.txt 2>&1; echo "$n exit $? $((SECONDS-s))s" >> "$S"; }
P='docker exec apollo-qa-db psql -U apollo -At'; K=$(node -p "require('crypto').randomBytes(12).toString('hex')")
B="$(grep ^DATABASE_URL .env | cut -d= -f2- | tr -d "\"'\r")"; A="$(echo "$B" | sed -E 's#/apollo(\?|$)#/apollo_hu50r2_rls\1#')"
case "$A" in *apollo_hu50r2_rls*) ;; *) echo "URL inesperada" >> "$S"; exit 1;; esac
rls(){ $P -d postgres -c "CREATE DATABASE apollo_hu50r2_rls" -c "CREATE ROLE qa_rls_hu50r2 LOGIN PASSWORD '$K' NOBYPASSRLS" >/dev/null
 DATABASE_URL="$A" node_modules/.bin/prisma migrate deploy 2>&1 | tail -2
 $P -d apollo_hu50r2_rls -c "GRANT USAGE ON SCHEMA public TO qa_rls_hu50r2" -c "GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO qa_rls_hu50r2" -c "GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO qa_rls_hu50r2" >/dev/null
 U="postgresql://qa_rls_hu50r2:$K@127.0.0.1:5434/apollo_hu50r2_rls?schema=public"
 RLS_TEST_DATABASE_URL="$U" DATABASE_URL="$U" node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --testRegex=rls.integration.test.ts --json --outputFile=$EV/regresion-rls-jest.json; r=$?
 $P -d postgres -c "DROP DATABASE apollo_hu50r2_rls WITH (FORCE)" -c "DROP ROLE qa_rls_hu50r2" >/dev/null; return $r; }
t regresion-rls-consola rls &
t regresion-jest-consola node node_modules/jest/bin/jest.js --maxWorkers=4 --json --outputFile=$EV/regresion-jest.json &
t regresion-eslint ../../node_modules/.bin/eslint --config ../../eslint.config.mjs src/espacios src/mis-capacitaciones src/capacitaciones/asignaciones src/usuarios &
(cd ../client; t regresion-tsc-cliente node_modules/.bin/tsc -p tsconfig.app.json --noEmit) &
(cd ../client; t regresion-vitest-cliente node_modules/.bin/vitest run src/features/trabajador src/features/espacios src/features/admin/usuarios src/features/admin/capacitaciones/MatrizPuestosPage.test.tsx) &
wait; echo FIN >> "$S"
