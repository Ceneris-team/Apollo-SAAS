# Tres bloques independientes a la vez: HU-34 (API y teléfonos), HU-30 y HU-31. Cada uno con su app y su base.
R=C:/Proyectos/APOLO/Apollo-SAAS; L=$R/qa/apollo/_local; EV=$R/qa/apollo/03_Evidencias/HU34/R2-fe3d0d0; J="$R/apps/api/node_modules/jest/bin/jest.js"; P="$R/apps/api/node_modules/playwright/cli.js"
C='{"testMatch":["**/*.test.cjs"],"testEnvironment":"node"}'; export QA_WEBKIT=C:/Users/Elliot/AppData/Local/ms-playwright/webkit-2405/Playwright.exe
h34(){ cd $L/hu34-r2; node $J --rootDir . --config "$C" --testTimeout 60000 --runInBand --verbose --json --outputFile=$EV/jest.json > $EV/jest.log 2>&1; echo "jest 34: $?"
 QA_SUF=webkit QA_W=2 node $P test --config pw.config.cjs --project iphone15 --project celular375 > $EV/pw-webkit.log 2>&1; echo "webkit 34: $?"; }
reg(){ n=$1; cd $L/hu34-r2-reg$n; node arrancar.cjs; for i in $(seq 1 60); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:31$n/api/)" = 200 ] && break; sleep 1; done
 node smoke.cjs > $EV/reg$n/smoke.log 2>&1; echo "smoke $n: $?"
 node $J --rootDir . --config "$C" --testTimeout 90000 --runInBand --verbose --json --outputFile=$EV/reg$n/jest.json > $EV/reg$n/jest.log 2>&1; echo "jest $n: $?"
 QA_SUF=laptop node $P test --config pw.config.cjs --project laptop --workers 2 > $EV/reg$n/pw.log 2>&1; echo "pw $n: $?"
 node -e "const p=require('./pids.json');for(const k in p)try{process.kill(p[k])}catch{}"; }
h34 & reg 30 & reg 31 & wait
for f in jest reg30/jest reg31/jest; do echo "== $f"; grep -aE '^Tests:|●.*›' $EV/$f.log | sort -u; done
for f in pw-webkit reg30/pw reg31/pw; do echo "== $f"; grep -aE '^ +[0-9]+ (passed|failed|flaky|skipped|did not)|^ +x ' $EV/$f.log; done
