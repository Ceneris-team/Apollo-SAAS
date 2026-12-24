# uso: regresion.sh 30|31  (base, API y web propias)
n=$1; R=C:/Proyectos/APOLO/Apollo-SAAS; cd $R/qa/apollo/_local/hu32-reg$n; E=$R/qa/apollo/03_Evidencias/HU32/R1-1dd323e/reg$n
node preparar.cjs > prep.log 2>&1 || { tail -5 prep.log; exit 1; }
node arrancar.cjs; for i in $(seq 1 60); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:31$n/api/)" = 200 ] && break; sleep 1; done
node smoke.cjs > $E/smoke.log 2>&1; echo "smoke $n: $?"
node $R/apps/api/node_modules/jest/bin/jest.js --rootDir . --config '{"testMatch":["**/*.test.cjs"],"testEnvironment":"node"}' --testTimeout 60000 --json --outputFile=$E/jest.json > $E/jest.log 2>&1; echo "jest $n: $?"; grep -E '^(Tests|Test Suites):|●.*›' $E/jest.log | sort -u
QA_SUF=laptop QA_WEBKIT= node $R/apps/api/node_modules/playwright/cli.js test --config pw.config.cjs --project laptop > $E/pw-laptop.log 2>&1; echo "pw $n: $?"; tail -12 $E/pw-laptop.log
