# QA HU-56 R3 · regresión base en paralelo (API, web, aislamiento, lint, paquetes, infra). Uso: regresion.sh <repo> <evidencias> <estado> <shims>
R=$1 EV=$2 S=$3; export PATH="$4:$PATH"; rm -f $S; cd $R/apps/api
t(){ n=$1; shift; s=$SECONDS; "$@" > $EV/$n.log 2>&1; echo "$n exit $? $((SECONDS-s))s" >> $S; }
P='docker exec apollo-qa-db psql -U apollo -At'; K=$(node -p "require('crypto').randomBytes(12).toString('hex')")
B="$(grep ^DATABASE_URL .env | cut -d= -f2- | tr -d "\"'\r")"; A="$(echo "$B" | sed -E 's#/apollo(\?|$)#/apollo_apo638_rls\1#')"
case "$A" in *apollo_apo638_rls*) ;; *) echo "URL inesperada" >> $S; exit 1;; esac
rls(){ $P -d postgres -c "CREATE DATABASE apollo_apo638_rls" -c "CREATE ROLE qa_rls_apo638 LOGIN PASSWORD '$K' NOBYPASSRLS" >/dev/null
 DATABASE_URL="$A" node_modules/.bin/prisma migrate deploy 2>&1 | tail -2
 $P -d apollo_apo638_rls -c "GRANT USAGE ON SCHEMA public TO qa_rls_apo638" -c "GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO qa_rls_apo638" -c "GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO qa_rls_apo638" >/dev/null
 U="postgresql://qa_rls_apo638:$K@127.0.0.1:5434/apollo_apo638_rls?schema=public"
 RLS_TEST_DATABASE_URL="$U" DATABASE_URL="$U" node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --testRegex=rls.integration.test.ts --json --outputFile=$EV/regresion-rls-jest.json; r=$?
 $P -d postgres -c "DROP DATABASE apollo_apo638_rls WITH (FORCE)" -c "DROP ROLE qa_rls_apo638" >/dev/null; return $r; }
t regresion-rls rls &
wait; echo FIN >> $S
