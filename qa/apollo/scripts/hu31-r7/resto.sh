cd C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu31-r7; export QA_WEBKIT=C:/Users/Elliot/AppData/Local/ms-playwright/webkit-2405/Playwright.exe
E=C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU31/R7-4a63b58; M=C:/Proyectos/APOLO/Apollo-SAAS/apps/api/node_modules
arriba(){ for i in $(seq 120); do curl -sf -o /dev/null http://127.0.0.1:$1/api/ && curl -sf -o /dev/null http://localhost:$2/ && return; sleep .5; done; echo "NO ARRANCA $1"; }
parar(){ node -e "for(const p of Object.values(require('$1/pids.json')))try{process.kill(p)}catch{}"; sleep 2; }
jr(){ (cd ../hu31-r7-reg$1 && node $M/jest/bin/jest.js --rootDir "$(pwd -W)" --testMatch '**/*.test.cjs' --testEnvironment node --testTimeout 90000 -i --json --outputFile=$E/reg$1/jest.json > $E/reg$1/jest.log 2>&1; echo "jest reg$1 $?"; grep -aE '^Tests:|●.*›' $E/reg$1/jest.log | sort -u); }
pr(){ (cd ../hu31-r7-reg$1 && QA_SUF=laptop QA_REP=playwright-laptop node $M/playwright/cli.js test --config pw.config.cjs --project laptop --workers 2 > $E/reg$1/pw.log 2>&1; echo "pw reg$1 $?"; grep -aE '^ +x |^ +[0-9]+ (passed|failed|flaky|did not)' $E/reg$1/pw.log); }
echo "== defectos en pantalla, API en Linux 1024 MB"
bash api-linux.sh >/dev/null; node -e "const {spawn}=require('child_process'),fs=require('fs'),f=fs.openSync('web.log','w'),p=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--port','5331','--strictPort'],{cwd:'C:/Proyectos/APOLO/Apollo-SAAS/apps/client',env:{...process.env,APOLLO_API_URL:'http://127.0.0.1:3131'},detached:true,windowsHide:true,stdio:['ignore',f,f]});p.unref();fs.writeFileSync('pids.json',JSON.stringify({web:p.pid}))"; arriba 3131 5331
QA_SPEC=qa_hu31_def259_ui.spec.cjs QA_SUF=def259 node $M/playwright/cli.js test --config pw.config.cjs --project laptop --workers 1 --repeat-each 2 > $E/playwright-def259.log 2>&1; echo "def259 $?"; grep -aE '^ +(ok|x) |^ +[0-9]+ (passed|failed)' $E/playwright-def259.log | cut -c1-170
echo "== cola CP-1231 en Linux"; bash jest.sh cola qa_hu31_cola; grep -aE '^ +(A \[|A \{|\{"s"|108mp)' $E/jest-cola.log
docker inspect -f 'tras pantalla y cola: {{.State.Status}}, reinicios {{.RestartCount}}, sin memoria: {{.State.OOMKilled}}' qa-hu31-1024 | tee $E/estado-api.log
docker rm -f qa-hu31-1024 >/dev/null; parar ../hu31-r7
echo "== regresión de HU-31"; node arrancar.cjs; arriba 3131 5331
bash jest.sh 7 qa_hu31_api7; bash jest.sh 8 qa_hu31_api8; bash jest.sh 9 qa_hu31_api9
QA_SPEC=qa_hu31_def_ui.spec.cjs QA_SUF=defectos node $M/playwright/cli.js test --config pw.config.cjs --project laptop -g CP-1124 > $E/playwright-defectos.log 2>&1; echo "defectos CP-1124 $?"
bash ui.sh laptop pixel7 iphone15 celular375; grep -ahE '^ +x ' $E/playwright-{laptop,pixel7,iphone15,celular375}.log; parar ../hu31-r7
echo "== vecinas"; (cd ../hu31-r7-reg34 && node arrancar.cjs); arriba 3134 5334; jr 34; jr 32; pr 34; pr 32; parar ../hu31-r7-reg34
(cd ../hu31-r7-reg30 && node arrancar.cjs); arriba 3130 5330; jr 30; pr 30; parar ../hu31-r7-reg30; echo FIN
