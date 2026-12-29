# pantalla de HU-31, un dispositivo tras otro (un solo navegador a la vez para no agotar la memoria)
cd "$(dirname "$0")"; E=../../03_Evidencias/HU31/R5-e620853; P=../../../../apps/api/node_modules/playwright/cli.js
for d in "$@"; do QA_SUF=$d node $P test --config pw.config.cjs --project $d > $E/playwright-$d.log 2>&1; echo "$d exit $?"; grep -aE '^ +[0-9]+ (passed|failed|flaky|skipped|did not)' $E/playwright-$d.log; done
