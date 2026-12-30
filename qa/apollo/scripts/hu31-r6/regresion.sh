cd C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu31-r6; export QA_WEBKIT=C:/Users/Elliot/AppData/Local/ms-playwright/webkit-2405/Playwright.exe
E=C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU31/R6-b36a01a; M=C:/Proyectos/APOLO/Apollo-SAAS/apps/api/node_modules
arriba(){ for i in $(seq 80); do curl -sf -o /dev/null http://127.0.0.1:$1/api/ && curl -sf -o /dev/null http://localhost:$2/ && return; sleep .5; done; echo "NO ARRANCA $1"; }
parar(){ node -e "for(const p of Object.values(require('$1/pids.json')))try{process.kill(p)}catch{}"; }
jr(){ (cd ../hu31-r6-reg$1 && node $M/jest/bin/jest.js --rootDir "$(pwd -W)" --testMatch '**/*.test.cjs' --testEnvironment node --testTimeout 90000 -i --json --outputFile=$E/reg$1/jest.json > $E/reg$1/jest.log 2>&1; echo "jest reg$1 $?"; grep -aE '^Tests:' $E/reg$1/jest.log); }
pr(){ (cd ../hu31-r6-reg$1 && QA_SUF=laptop QA_REP=playwright-laptop node $M/playwright/cli.js test --config pw.config.cjs --project laptop --workers 2 > $E/reg$1/pw.log 2>&1; echo "pw reg$1 $?"; grep -aE '^ +[0-9]+ (passed|failed|flaky|did not)' $E/reg$1/pw.log); }
node api-sola.cjs; arriba 3131 5331
bash jest.sh 7 qa_hu31_api7; bash jest.sh 8 qa_hu31_api8
QA_SPEC=qa_hu31_def_ui.spec.cjs QA_SUF=defectos node $M/playwright/cli.js test --config pw.config.cjs --project laptop -g CP-1124 > $E/playwright-defectos.log 2>&1; echo "defectos $?"
bash ui.sh laptop pixel7 iphone15 celular375; parar ../hu31-r6
(cd ../hu31-r6-reg34 && node arrancar.cjs); arriba 3134 5334; jr 34; jr 32; pr 34; pr 32; parar ../hu31-r6-reg34; sleep 2
(cd ../hu31-r6-reg30 && node arrancar.cjs); arriba 3130 5330; jr 30; pr 30; parar ../hu31-r6-reg30; echo FIN
