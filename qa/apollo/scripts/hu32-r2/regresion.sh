# HU-34 (misma app de HU-32) y luego HU-30 y HU-31 con base y app propias
R=C:/Proyectos/APOLO/Apollo-SAAS; L=$R/qa/apollo/_local; E=$R/qa/apollo/03_Evidencias/HU32/R2-609cbca; J="$R/apps/api/node_modules/jest/bin/jest.js"; P="$R/apps/api/node_modules/playwright/cli.js"
C='{"testMatch":["**/*.test.cjs"],"testEnvironment":"node"}'
cd $L/hu32-r2-reg34; node $J --rootDir . --config "$C" --testTimeout 60000 --testNamePattern "^(?!.*(un espacio nuevo|informativo .HU-31.))" --verbose --json --outputFile=$E/reg34/jest.json > $E/reg34/jest.log 2>&1; echo "jest 34: $?"
node $P test --config pw.config.cjs --grep-invert CP-1047 > $E/reg34/pw.log 2>&1; echo "pw 34: $?"
for n in 30 31; do cd $L/hu32-r2-reg$n; node preparar.cjs > $E/reg$n/base.log 2>&1 || { echo "base $n mal"; tail -5 $E/reg$n/base.log; continue; }
node arrancar.cjs; for i in $(seq 1 60); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:31$n/api/)" = 200 ] && break; sleep 1; done
node smoke.cjs > $E/reg$n/smoke.log 2>&1; echo "smoke $n: $?"
node $J --rootDir . --config "$C" --testTimeout 90000 --runInBand --verbose --json --outputFile=$E/reg$n/jest.json > $E/reg$n/jest.log 2>&1; echo "jest $n: $?"
QA_SUF=laptop node $P test --config pw.config.cjs --project laptop > $E/reg$n/pw.log 2>&1; echo "pw $n: $?"
node -e "const p=require('./pids.json');for(const k in p)try{process.kill(p[k])}catch{}"; done
for n in 34 30 31; do echo "== $n"; grep -aE '^Tests:|✕' $E/reg$n/jest.log; grep -aE '^ +[0-9]+ (passed|failed|flaky|skipped|did not)|^ +\[.*›' $E/reg$n/pw.log; done
