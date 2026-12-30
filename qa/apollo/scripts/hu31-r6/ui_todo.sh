cd C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu31-r6; export QA_WEBKIT=C:/Users/Elliot/AppData/Local/ms-playwright/webkit-2405/Playwright.exe
E=C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU31/R6-b36a01a; P=C:/Proyectos/APOLO/Apollo-SAAS/apps/api/node_modules/playwright/cli.js
QA_SPEC=qa_hu31_def_ui.spec.cjs QA_SUF=defectos node $P test --config pw.config.cjs --project laptop > $E/playwright-defectos.log 2>&1; echo "defectos $?"
bash ui.sh laptop pixel7 iphone15 celular375
for n in 30 32 34; do cd ../hu31-r6-reg$n; QA_SUF=laptop QA_REP=playwright node $P test --config pw.config.cjs --project laptop --workers 2 > $E/reg$n/pw.log 2>&1; echo "reg$n $?"; grep -aE '^ +[0-9]+ (passed|failed|flaky|did not)' $E/reg$n/pw.log; done; echo FIN
